"""Studio accounts for descendants and reserves capacity before lazy kernel spawns."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from cad.engine import studio_memory as memory


class BudgetTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name) / 'budget.json'
        patch = mock.patch.object(memory, '_file', return_value=self.path)
        patch.start()
        self.addCleanup(patch.stop)
        patch = mock.patch.dict(os.environ, {'CAD_STUDIO_ENGINE': '1', 'CAD_ENGINE_WORKER_RSS_MB': '1200'})
        patch.start()
        self.addCleanup(patch.stop)
        memory.configure()
        patch = mock.patch.object(memory.time, "monotonic", side_effect=range(10000))
        patch.start()
        self.addCleanup(patch.stop)
        self.measured = {os.getpid(): 100.0}
        patch = mock.patch.object(memory, '_snapshot', side_effect=lambda _: dict(self.measured))
        patch.start()
        self.addCleanup(patch.stop)

    def test_pool_reserves_unstarted_slots_and_recycles_without_double_counting(self):
        pool = memory.Reservation(4, partial=True)
        self.assertEqual(pool.slots, 2)
        self.assertEqual(memory.resident(), 1124)
        with self.assertRaises(MemoryError):
            memory.Reservation(1)
        self.measured[123] = 700
        pool.started(123)
        self.assertEqual(memory.resident(), 1312)
        del self.measured[123]
        self.assertEqual(memory.resident(), 1124)
        pool.close()
        self.assertEqual(memory.resident(), 100)

    def test_descendants_and_failed_spawns_count_without_leaking_reservations(self):
        self.measured[456] = 800
        with mock.patch('subprocess.Popen') as popen:
            with self.assertRaises(MemoryError):
                memory.spawn(['unused'])
            popen.assert_not_called()
        del self.measured[456]
        with mock.patch('subprocess.Popen', side_effect=OSError('failed')):
            with self.assertRaises(OSError):
                memory.spawn(['unused'])
        self.assertEqual(memory.resident(), 100)

    def test_closed_pool_still_counts_living_children(self):
        pool = memory.Reservation(2)
        self.measured[123] = 50
        pool.started(123)
        pool.close()
        self.assertEqual(memory.resident(), 612)
        del self.measured[123]
        self.assertEqual(memory.resident(), 100)

    def test_supervisor_includes_unregistered_descendants(self):
        from cad_server.engine.supervisor import Supervisor
        self.measured[456] = 800
        supervisor = Supervisor(1, [])
        self.assertEqual(supervisor.resident(), 900)

    def test_no_record_leaves_standalone_library_unchanged(self):
        self.path.unlink()
        self.assertIsNone(memory.resident())
        self.assertEqual(memory.Reservation(20).slots, 20)


if __name__ == '__main__':
    unittest.main()
