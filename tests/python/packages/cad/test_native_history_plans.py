"""Native-only source plans retain comments and bounded dependency semantics."""
import unittest
from cad.edit import deleting

class NativePlans(unittest.TestCase):
    def test_exclusive_selector_moves_with_consumer_and_leading_comment(self):
        source='def part():\r\n    body = base()\r\n    body -= hole()\r\n    # Agent: selection belongs to this rounding\r\n    edges = body.edges().filter_by(bd.Axis.Z)\r\n    body = bd.fillet(edges, 1)  # keep rationale\r\n    return body\r\n'
        result,_=deleting.native_move(source,[6],'Round',3)
        self.assertLess(result.index('# Agent:'),result.index('edges ='))
        self.assertLess(result.index('edges ='),result.index('body = bd.fillet'))
        self.assertLess(result.index('body = bd.fillet'),result.index('body -= hole'))
        self.assertEqual(result.count('# keep rationale'),1)
        self.assertNotIn('\n',result.replace('\r\n',''))
        with self.assertRaises(deleting.DeleteError):
            deleting.move(source,[5,6],'Round',3)  # Ordinary Studio behavior unchanged.

    def test_shared_selector_or_helper_call_is_not_moved_implicitly(self):
        for selector,extra in [('body.edges()','    inspect(edges)\n'),('choose_edges(body)','')]:
            source=f'def part():\n    body = base()\n    body -= hole()\n    edges = {selector}\n    body = bd.fillet(edges, 1)\n{extra}    return body\n'
            with self.assertRaises(deleting.DeleteError):
                deleting.native_move(source,[5],'Round',3)

    def test_finishing_alias_is_retained_and_inline_comment_survives_delete(self):
        source='def part():\n    body = base()\n    rounded = bd.fillet(body.edges(), 1)  # agent: rounding choice\n    return rounded\n'
        result,_=deleting.native_delete(source,[3],'Round',finishing_lines={3})
        self.assertIn('rounded = body  # agent: rounding choice',result)
        source='def part():\n    body = base()\n    body = bd.chamfer(body.edges(), 1)  # agent: safety\n    return body\n'
        result,_=deleting.native_delete(source,[3],'Bevel',finishing_lines={3})
        self.assertIn('    # agent: safety\n',result)
        self.assertNotIn('chamfer',result)

    def test_unknown_alias_or_unrequested_dependent_is_refused(self):
        source='def part():\n    body = base()\n    rounded = custom_rounding(body)\n    return rounded\n'
        with self.assertRaises(deleting.DeleteError):
            deleting.native_delete(source,[3],'Round',finishing_lines={3})
        source='def part():\n    body = base()\n    cut = make_tool()\n    body -= cut\n    return body\n'
        with self.assertRaises(deleting.DeleteError):
            deleting.native_delete(source,[3],'Cut')
        result,_=deleting.native_delete(source,[3,4],'Cut and child')
        self.assertNotIn('make_tool',result)
