"""Queued hand edits keep the latest request for each script without dropping other parts."""
import sys
import threading
import unittest
from pathlib import Path
from unittest import mock

from cad.edit.service import _Builds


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
