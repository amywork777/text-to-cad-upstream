"""Retirement can publish whole bytes while a viewer waits for its worker lease."""
import threading
import unittest
from cad.engine.serve import Server
from tests.python.support.http_listener import listener
ID='852cbd37-0de2-5702-9748-7a1e4a043de7'
def structure(name):
    return {'name':name,'prototypes':[],'instances':[]}
class RetirementPublication(unittest.TestCase):
    def setUp(self):
        self.server=Server(mesh_mode='inline',http_factory=listener)
        self.addCleanup(self.server.stop)
    def test_drain_unblocks_pending_viewer_and_retains_whole_bytes(self):
        loading=threading.Event();drained=threading.Event();cleanup=threading.Event();result=[]
        def load():
            loading.set()
            while not drained.wait(.01):
                if cleanup.is_set(): return structure('aborted'),{}
            if getattr(self, 'worker_failed', False):
                raise ValueError('retired worker no longer holds the result')
            return structure('late partial read'),{}
        self.server.register_model(ID,'assembly',load,1)
        reader=threading.Thread(target=lambda:result.append(self.server.document(ID)),daemon=True)
        reader.start();self.assertTrue(loading.wait(1))
        def drain():
            self.server.keep(ID,structure('whole retired document'),{},1,b'whole-xbf')
            drained.set()
        retiring=threading.Thread(target=drain,daemon=True);retiring.start()
        try:
            self.assertTrue(drained.wait(1),'retirement waited for viewer lock while viewer awaited retirement')
            reader.join(1);self.assertFalse(reader.is_alive())
            self.assertEqual(result[0].xbf,b'whole-xbf')
            self.assertEqual(result[0].structure['name'],'whole retired document')
        finally:
            cleanup.set();reader.join(1);retiring.join(1)
    def test_failed_pending_lease_uses_drained_document(self):
        self.worker_failed = True
        self.test_drain_unblocks_pending_viewer_and_retains_whole_bytes()

    def test_old_retirement_does_not_replace_new_build_and_pending_read_retries(self):
        loading=threading.Event();release=threading.Event();result=[]
        def old_load():
            loading.set();release.wait(2)
            return structure('old pending'),{}
        self.server.register_model(ID,'assembly',old_load,1)
        reader=threading.Thread(target=lambda:result.append(self.server.document(ID)),daemon=True)
        reader.start();self.assertTrue(loading.wait(1))
        self.server.register_model(ID,'assembly',lambda:(structure('new build'),{},b'new-xbf'),2)
        self.server.keep(ID,structure('stale retirement'),{},1,b'old-xbf')
        self.assertFalse(self.server.has(ID,1))
        release.set();reader.join(1);self.assertFalse(reader.is_alive())
        self.assertEqual(result[0].structure['name'],'new build')
        self.assertEqual(result[0].xbf,b'new-xbf')
        self.assertTrue(self.server.has(ID,2,whole=True))
