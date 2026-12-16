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

    def test_native_edit_rehydrates_registry_after_another_part_was_traced(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            other=script.parent/'other.py'
            other.write_text('import build123d as bd\nfrom cad import model\nWIDTH=10\n@model\ndef other():\n    return bd.Box(WIDTH,10,10)\n')
            tracer.trace({**request,'script':str(other)})
            self.assertNotIn(literal,tracer.LITERALS)
            before=script.read_bytes();other_before=other.read_bytes()
            reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'8','native_validate':True})
            self.assertFalse(reply['ok']);self.assertIn('height too short',reply['error'])
            self.assertEqual(script.read_bytes(),before);self.assertEqual(other.read_bytes(),other_before)
            reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'70','native_validate':True})
            self.assertTrue(reply['ok'],reply.get('error'))
            self.assertIn(b'HEIGHT = 70',script.read_bytes())

    def test_restored_source_uses_current_literal_span_and_rejects_old_hashes(self):
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            script.write_bytes(script.read_bytes().replace(b'HEIGHT = 60',b'HEIGHT = 60.0'))
            restored=tracer.trace(request)
            # Simulate another part's trace evicting the numeric registry while
            # the restored source's editor and native projection stay cached.
            tracer.LITERALS.clear()
            reply=tracer.edit({**request,'files':initial['files'],'literal':literal,'text':'70','native_validate':True})
            self.assertFalse(reply['ok']);self.assertIn(b'HEIGHT = 60.0',script.read_bytes())
            reply=tracer.edit({**request,'files':restored['files'],'literal':literal,'text':'70','native_validate':True})
            self.assertTrue(reply['ok'],reply.get('error'))
            self.assertIn(b'HEIGHT = 70.0',script.read_bytes())

    def test_native_structural_splice_prepares_target_context_after_other_part(self):
        from cad.edit import commands
        with tempfile.TemporaryDirectory() as folder:
            script,request,initial,literal=self.fixture(folder)
            other=script.parent/'other.py';other.write_text(SOURCE.replace('HEIGHT = 60','HEIGHT = 45'))
            tracer.trace({**request,'script':str(other)})
            before=script.read_bytes();other_before=other.read_bytes()
            new=before.decode().replace('    return bd.Box','    # native structure transaction\r\n    return bd.Box')
            reply=tracer.edit({**request,'files':initial['files'],'native_validate':True,
                              'native_splice':{'file':'part.py','hunks':commands.hunks(before.decode(),new)}})
            self.assertTrue(reply['ok'],reply.get('error'))
            self.assertEqual(script.read_bytes(),new.encode());self.assertEqual(other.read_bytes(),other_before)
