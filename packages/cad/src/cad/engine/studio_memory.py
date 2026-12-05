"""Studio's shared admission budget, including kernel pools and worker descendants.

A pool reserves its maximum slots before construction, so recycling a reader never waits on a
worker that is waiting for that reader. Actual footprint above a reservation is counted too.
This is admission control, not a promise to bound arbitrary native allocations during a build.
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import threading
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

SLOT_MB = 512.0
_LOCK = threading.RLock()
_LAST = ("", 0.0, None)


def _file() -> Path:
    from cad.engine.places import engine_dir
    return engine_dir() / "studio-memory.json"


def configure() -> None:
    if os.environ.get("CAD_STUDIO_ENGINE") != "1":
        return
    from cad.engine.worker import rss_cap_mb
    path = _file()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"root": os.getpid(), "cap": rss_cap_mb(), "leases": {}}))


def _snapshot(root: int) -> dict[int, float]:
    from cad_server._internal.releases import _ps_rows, _windows_rows
    from cad.engine.worker import footprint_mb
    rows = _windows_rows() if os.name == "nt" else _ps_rows()
    if rows is None:
        raise MemoryError("Studio cannot measure its process tree; no kernel process was started")
    parents = {pid: parent for pid, parent, _ in rows}
    if root not in parents:
        return {}
    ids = {root}
    while True:
        added = {pid for pid, parent in parents.items() if parent in ids} - ids
        if not added:
            break
        ids.update(added)
    if os.getpid() not in ids:
        return {}  # A stale record, or a library caller outside this engine.
    measured = {}
    for pid in ids:
        value = footprint_mb(pid)
        if value is not None:
            measured[pid] = value
        elif pid in (root, os.getpid()):
            raise MemoryError("Studio cannot measure its engine; no kernel process was started")
        else:
            if os.name != "nt":
                try:
                    os.kill(pid, 0)
                except ProcessLookupError:
                    continue
                except PermissionError:
                    pass
            measured[pid] = SLOT_MB  # An inaccessible live child is not free.
    return measured


def _charge(state: dict, measured: dict[int, float]) -> float:
    charged = dict(measured)
    empty = 0
    for token, lease in list(state["leases"].items()):
        if lease["owner"] not in measured:
            del state["leases"][token]
            continue
        live = [pid for pid in lease["pids"] if pid in measured]
        lease["pids"] = live
        for pid in live:
            charged[pid] = max(charged[pid], SLOT_MB)
        empty += max(0, lease["slots"] - len(live)) if not lease["closed"] else 0
        if lease["closed"] and not live:
            del state["leases"][token]
    return sum(charged.values()) + empty * SLOT_MB


@contextmanager
def _state(*, sample: bool = True):
    path = _file()
    if not path.exists():
        yield None, {}
        return
    from cad_server._internal.file_lock import exclusive
    with _LOCK, exclusive(path.with_suffix(".lock")):
        state = json.loads(path.read_text())
        measured = _snapshot(state["root"]) if sample else {}
        if sample and not measured:
            yield None, {}
            return
        try:
            yield state, measured
        finally:
            temporary = path.with_suffix(".tmp")
            temporary.write_text(json.dumps(state))
            temporary.replace(path)


def resident() -> float | None:
    global _LAST
    path = str(_file())
    with _LOCK:
        if _LAST[0] == path and time.monotonic() - _LAST[1] < 0.5:
            return _LAST[2]
        with _state() as (state, measured):
            value = None if state is None else _charge(state, measured)
        _LAST = (path, time.monotonic(), value)
        return value


class Reservation:
    def __init__(self, slots: int, *, partial: bool = False):
        self.token = uuid.uuid4().hex
        self.slots = slots
        with _state() as (state, measured):
            if state is None:
                return
            used = _charge(state, measured)
            cap = state["cap"]
            if cap is not None:
                available = max(0, int((cap - used) // SLOT_MB))
                if partial:
                    self.slots = min(slots, available)
                if self.slots < 1 or self.slots > available:
                    raise MemoryError(f"Studio kernel admission refused: {used:.0f} MiB held, "
                                      f"{slots * SLOT_MB:.0f} MiB requested, {cap:.0f} MiB budget")
            state["leases"][self.token] = {"owner": os.getpid(), "slots": self.slots,
                                            "pids": [], "closed": False}

    def started(self, pid: int) -> None:
        with _state(sample=False) as (state, _):
            if state is not None and self.token in state["leases"]:
                state["leases"][self.token]["pids"].append(pid)

    def close(self) -> None:
        with _state(sample=False) as (state, _):
            if state is not None and self.token in state["leases"]:
                state["leases"][self.token]["closed"] = True


def spawn(*args, **kwargs):
    import subprocess
    held = Reservation(1)
    try:
        child = subprocess.Popen(*args, **kwargs)
        held.started(child.pid)
        return child
    finally:
        held.close()


def process_pool(workers: int, **options):
    with _state() as (state, _):
        active = state is not None
    if not active:
        return concurrent.futures.ProcessPoolExecutor(workers, **options)
    held = Reservation(workers, partial=True)

    class ProcessPool(concurrent.futures.ProcessPoolExecutor):
        def _spawn_process(self):
            before = set(self._processes)
            super()._spawn_process()
            for pid in set(self._processes) - before:
                held.started(pid)

        def shutdown(self, wait=True, *, cancel_futures=False):
            try:
                return super().shutdown(wait=wait, cancel_futures=cancel_futures)
            finally:
                held.close()

    try:
        return ProcessPool(held.slots, **options)
    except BaseException:
        held.close()
        raise
