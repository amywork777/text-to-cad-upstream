"""The edit service's warm build process: one Python kept between hand edits, so a size typed waits for its part's
build and never for an interpreter to start and import the engine's client first.

It takes one part script a line on stdin (a JSON string) and answers each with a line of JSON on stdout:
``{"error": null}``, or why it did not build. The build itself is the engine's (``cad.engine.api.build_script``), in the
worker that holds the part, as the agent's run builds it; no kernel loads here. ``service._Builds`` starts it, asks it
one script at a time and ends it; it ends by itself once the process that started it is gone."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def build(script: str) -> str | None:
    """One part built again by the engine that runs: None, or why it failed."""
    from cad.engine import api

    # Each build is a run of its own, as it was when each had a process of its own: the worker loads the script afresh.
    api._RUN.clear()
    try:
        report = api.build_script(Path(script), progress=False)
    except Exception as error:  # noqa: BLE001 - said to the person as the part's build error
        return str(error) or type(error).__name__
    failed = next((row for row in report.models if not row.get("ok")), None)
    return None if failed is None else str(failed.get("error") or "the build failed").strip()


def main() -> None:
    from cad.edit.service import end_with_parent, never_start_engine

    end_with_parent(1)
    never_start_engine()
    from cad.engine import api  # noqa: F401 - imported before the first edit asks for a build

    # What anything prints here is not an answer: the answers keep the real stdout.
    answers, sys.stdout = sys.stdout, sys.stderr
    home = os.getcwd()
    for line in sys.stdin:
        script = json.loads(line)
        try:
            os.chdir(Path(script).parent)
            error = build(script)
        except OSError as failure:
            error = str(failure)
        finally:
            os.chdir(home)  # Windows holds the folder a process is in: a project stays free to move
        answers.write(json.dumps({"error": error}) + "\n")
        answers.flush()


if __name__ == "__main__":
    main()
