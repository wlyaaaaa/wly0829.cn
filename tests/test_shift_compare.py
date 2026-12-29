import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import shift_compare as shift


class CompareViews(unittest.TestCase):
    def test_views_on_both_sides_and_report(self):
        full = [(1920, 1080), (2560, 1440), (1440, 2560), (1440, 1000), (900, 1200)]
        for flag in ([], ['--views', 'full'], ['--views', 'quick']):
            with self.subTest(flag=flag), TemporaryDirectory() as tmp:
                root, out = Path(tmp), Path(tmp) / 'report'
                shift.save(root / 'release-identity.json', {'release_id': 'local'})
                shift.save(root / 'release-manifest.json', {'files': ['projects/index.html']})
                for name in ('clock', 'public'):
                    shift.save(root / (name + '.json'), {})
                argv = ['shift_compare', '--old', tmp, '--new', tmp, '--fixture', tmp,
                        '--out', str(out), '--pages', '/projects/', '--no-fill', *flag]

                def capture(browser, dist, rows, *args):
                    return dict(version='local', source='unit', browser='test', seconds=0, rows=rows)

                with patch.object(sys, 'argv', argv), patch.object(shift, 'sync_playwright'), \
                        patch.object(shift, 'capture', capture):
                    self.assertEqual(shift.main(), 2)  # 没有原图，仍须报告未拍全
                quick = 'quick' in flag
                for side in ('old', 'new'):
                    rows = shift.read(out / side / 'capture.json')['rows']
                    self.assertEqual([(r['width'], r['height']) for r in rows], full[::4] if quick else full)
                title = (out / 'compare.md').read_text('utf8').splitlines()[0]
                self.assertIn('2 宽快速对照' if quick else '5 宽全量对照', title)
