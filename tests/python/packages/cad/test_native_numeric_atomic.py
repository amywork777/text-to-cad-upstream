"""Native numeric synchronization validates source before atomically replacing it."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from cad.edit import tracer, service

SOURCE = '''import build123d as bd
from cad import model
HEIGHT = 60
THICKNESS = 6
@model
def part():
    assert THICKNESS < (HEIGHT - 6) / 2, "height too short"
    return bd.Box(20, THICKNESS, HEIGHT)
'''

class NativeNumericAtomic(unittest.TestCase):
    def fixture(self, folder):
        root = Path(folder).resolve(); (root/'.git').mkdir()
        script = root/'part.py';script.write_bytes(SOURCE.replace('\n','\r\n').encode())
        request={'script':str(script),'root':str(root),'mesh':False}
        initial=tracer.trace(request)
        self.assertTrue(initial['ok'],initial.get('error'))
        literal=next(p['id'] for p in initial['params'] if p['name']=='HEIGHT')
        return script,request,initial,literal

    def test_invalid_native_literal_keeps_exact_source_bytes_and_valid_trace(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            before=script.read_bytes()
            reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'8','native_validate':True})
            self.assertFalse(reply['ok']);self.assertNotIn('change',reply)
            self.assertIn('height too short',reply['error'])
            self.assertEqual(script.read_bytes(),before)
            self.assertTrue(tracer.trace(request)['ok'])

    def test_valid_native_literal_commits_preserving_line_endings(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            before=script.read_bytes()
            reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'70','native_validate':True})
            self.assertTrue(reply['ok'],reply.get('error'))
            self.assertEqual(script.read_bytes(),before.replace(b'HEIGHT = 60',b'HEIGHT = 70'))
            self.assertIn('change',reply)

    def test_concurrent_agent_edit_is_not_overwritten_by_candidate(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            agent=script.read_bytes()+b'# agent retained\r\n'
            run=tracer.trace
            def concurrent(request):
                reply=run(request)
                if tracer.UNSAVED:
                    script.write_bytes(agent)
                return reply
            with patch.object(tracer,'trace',concurrent):
                reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'70','native_validate':True})
            self.assertFalse(reply['ok']);self.assertEqual(script.read_bytes(),agent)

    def test_service_gates_preflight_to_native_no_rebuild_requests(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            editor=service.EditService(build=False)
            with patch.object(editor._tracer,'ask',return_value={'ok':False,'error':'test refusal'}) as ask:
                editor.change({'file':str(script),'files':initial['files'],'literal':literal,'text':'8','rebuild':False})
                self.assertTrue(ask.call_args.args[0]['native_validate'])
                editor.change({'file':str(script),'files':initial['files'],'literal':literal,'text':'8'})
                self.assertNotIn('native_validate',ask.call_args.args[0])
