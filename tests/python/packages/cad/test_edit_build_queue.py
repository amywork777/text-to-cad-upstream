"""Queued hand edits keep the latest request for each script without dropping other parts."""
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from cad.edit.service import BUILD_TIMEOUT, _Builder, _Builds

# A build process's stand-in: it answers each script with its own number and how many it has been asked.
_ANSWERS = """
import json, os, sys
for count, line in enumerate(sys.stdin, 1):
    script = json.loads(line)
    print("a print of the part's own", flush=True)
    if script.endswith("dies.py"):
        sys.stderr.write("Traceback\\nMemoryError: no room\\n")
        raise SystemExit(3)
    print(json.dumps({"error": f"{os.getpid()} {count}"}), flush=True)
"""


class BuildQueueTests(unittest.TestCase):
    def test_burst_coalesces_each_script_and_keeps_other_parts(self):
        entered, release, finished = threading.Event(), threading.Event(), threading.Event()
        calls = []
        a, b, end = map(Path, ('a.py', 'b.py', 'end.py'))

        def build(_, path):
            calls.append(path)
            if len(calls) == 1:
                entered.set()
                self.assertTrue(release.wait(5))
            if path == end:
                finished.set()
            return None

        with mock.patch.object(_Builds, '_build', build), mock.patch('cad.edit.service.document_of', return_value=None):
            builds = _Builds((sys.executable,))
            try:
                builds.start([a])
                self.assertTrue(entered.wait(5))
                builds.start([b])
                for _ in range(10):
                    builds.start([a])
                self.assertTrue(builds.pending(a))
                self.assertTrue(builds.pending(b))
                builds.start([end])
                release.set()
                self.assertTrue(finished.wait(5))
                self.assertEqual(calls, [a, b, a, end])
                self.assertFalse(builds.pending(a))
                self.assertFalse(builds.pending(b))
            finally:
                release.set()
                builds.stop()

    def test_the_part_on_screen_never_waits_for_the_last_edits_other_parts(self):
        shown, other = Path('shown.py'), Path('other.py')
        building, release, again = threading.Event(), threading.Event(), threading.Event()
        calls = []

        def build(_, path, front=False):
            calls.append((path, front))
            if path == other:
                building.set()
                self.assertTrue(release.wait(5))
            elif len(calls) > 1:
                again.set()
            return None

        with mock.patch.object(_Builds, '_build', build), mock.patch('cad.edit.service.document_of', side_effect=str):
            builds = _Builds((sys.executable,))
            try:
                builds.start([shown, other], shown)
                self.assertTrue(building.wait(5))
                first = builds.snapshot()['batch']
                builds.start([shown, other], shown)
                self.assertTrue(again.wait(5))
                self.assertEqual(calls, [(shown, True), (other, False), (shown, True)])
                status = builds.snapshot()
                self.assertEqual((status['batch'], status['documents']), (first + 1, ['shown.py', 'other.py']))
                self.assertTrue(builds.pending(other))
            finally:
                release.set()
                builds.stop()


class WarmBuilderTests(unittest.TestCase):
    def test_one_process_answers_every_build_and_one_that_dies_is_replaced(self):
        with tempfile.TemporaryDirectory() as folder:
            stand_in = Path(folder) / 'builder.py'
            stand_in.write_text(_ANSWERS, encoding='utf-8')
            builder = _Builder((sys.executable,))
            started = builder.start

            def ask(name):
                return builder.build(started(), Path(name), BUILD_TIMEOUT)

            with mock.patch('cad.edit.service._BUILDER', f'exec(open({str(stand_in)!r}).read())'):
                try:
                    first, second = ask('a.py').split(), ask('b.py').split()
                    self.assertEqual((first[0], first[1], second[1]), (second[0], '1', '2'))
                    self.assertIn('MemoryError: no room', ask('dies.py'))
                    after = ask('a.py').split()
                    self.assertNotEqual(after[0], first[0])
                    self.assertEqual(after[1], '1')
                    running = builder.process
                finally:
                    builder.stop()
            self.assertIsNotNone(running.poll())
