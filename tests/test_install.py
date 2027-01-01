import contextlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT/'tests/fixtures/spaces-0.1.18'
spec = importlib.util.spec_from_file_location('install', ROOT/'install.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def block(mod, id, **content):
    return {'type': 'block', 'id': id, 'size': {'weight': 1}, 'min': 90, 'content': {'mod': mod, **content}}


def sidebar(spaces='spaces'):
    """Herdr App 0.1.18's main layout: Spaces and Agents share a column in the sidebar."""
    return {'id': 'root', 'type': 'row', 'children': [
        {'id': 'sidebar', 'type': 'column', 'size': {'px': 268}, 'children': [
            {'id': 'sidebar-lists', 'type': 'column', 'children': [
                block(spaces, 'spaces'), block('agents-with-usage', 'agents'), block('nostr-inbox', 'nostr-inbox')]}]},
        {'id': 'work', 'type': 'column', 'children': [block('tabs', 'tabs')]}]}


class Patch(unittest.TestCase):
    source = (FIXTURE/'main.js').read_text()

    def test_three_insertions_and_nothing_else(self):
        out = m.patch(self.source)
        self.assertEqual(out.replace('import { SpaceIcons } from "./space-icons.js";\n', '')
                         .replace('    this.spaceIcons = new SpaceIcons(cx);\n', '')
                         .replace('this.spaceIcons.mark(w.name, 18) ?? ', ''), self.source)
        self.assertIn('from "herdr";\nimport { SpaceIcons } from "./space-icons.js";\n', out)
        self.assertIn('  init(_props, cx) {\n    this.spaceIcons = new SpaceIcons(cx);\n', out)
        self.assertIn('el.child(this.spaceIcons.mark(w.name, 18) ?? h_flex().size(18)', out)

    def test_windows_line_endings(self):
        self.assertEqual(m.patch(self.source.replace('\n', '\r\n')), m.patch(self.source))

    def test_an_unknown_shape_is_refused(self):
        broken = {
            'letter mark gone': self.source.replace('spaceAvatar(w.name)', 'mark(w)'),
            'two inits': self.source + '\nclass X {\n  init(_props, cx) {\n  }\n}\n',
            'no herdr import': self.source.replace('from "herdr";', 'from "herdr-next";'),
            'already patched': m.patch(self.source),
        }
        for what, source in broken.items():
            with self.subTest(what), self.assertRaises(ValueError):
                m.patch(source)


class Layout(unittest.TestCase):
    def test_spaces_block_is_repointed_and_nothing_else(self):
        layout = sidebar()
        self.assertTrue(m.use_icons(layout))
        self.assertEqual(layout, sidebar('spaces-with-icons'))
        self.assertFalse(m.use_icons(layout))  # already
        self.assertTrue(m.repoint(layout, m.MOD, m.SHIPPED))
        self.assertEqual(layout, sidebar())

    def test_props_stay(self):
        layout = sidebar()
        layout['children'][0]['children'][0]['children'][0]['content']['props'] = {'x': 1}
        m.use_icons(layout)
        self.assertEqual(layout['children'][0]['children'][0]['children'][0]['content'],
                         {'mod': 'spaces-with-icons', 'props': {'x': 1}})

    def test_layouts_without_spaces_are_refused_unchanged(self):
        sheet = sidebar('sheet-side')
        sheet['children'][0]['children'][0]['children'][0]['content']['props'] = {'part': 'spaces'}
        for layout, words in ((sheet, 'sheet-side'), (sidebar('my-spaces'), 'No block')):
            before = json.dumps(layout)
            with self.assertRaisesRegex(ValueError, words):
                m.use_icons(layout)
            self.assertEqual(json.dumps(layout), before)


class Actions(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = Path(tmp.name)
        shutil.copytree(FIXTURE, self.app/'mods/spaces')
        (self.app/'mods/spaces/jsconfig.json').write_text('{}')  # the app's own, not copied
        (self.app/'layouts').mkdir()
        self.layout = self.app/'layouts/mine.json'
        self.layout.write_text(json.dumps(sidebar()))
        self.dest = self.app/'mods/spaces-with-icons'
        self.checked = []

    def run_main(self, *argv, fail=False):
        def fake(cmd, **_):
            self.checked.append(sorted(p.name for p in Path(cmd[2]).iterdir()))
            return Mock(returncode=1 if fail else 0, stdout='boom' if fail else '', stderr='')
        out = io.StringIO()
        env = {'HERDR_APP_HOME': str(self.app), 'HERDR_APP_BIN': '/bin/herdr-app'}
        with patch.dict('os.environ', env), patch.object(m.subprocess, 'run', fake), \
                patch.object(m.subprocess, 'check_output', return_value=b'{"layout": "mine"}'), \
                contextlib.redirect_stdout(out):
            m.main(list(argv))
        return out.getvalue()

    def files(self):
        return sorted(p.name for p in self.dest.iterdir())

    def test_install_upgrade_uninstall(self):
        out = self.run_main('install')
        self.assertEqual(self.checked, [['main.js', 'mod.json', 'space-icons.js']])
        self.assertEqual(self.files(), ['main.js', 'mod.json', 'space-icons.js'])
        self.assertTrue((self.dest/'main.js').read_text().startswith('// Generated by herdr-mod-space-icons '))
        self.assertEqual((self.dest/'mod.json').read_bytes(), (FIXTURE/'mod.json').read_bytes())
        self.assertEqual(json.loads(self.layout.read_text()), sidebar('spaces-with-icons'))
        self.assertTrue((self.app/'space-icons').is_dir())
        self.assertEqual(len(list(self.app.glob('layouts/mine.before-herdr-mod-space-icons-*.bak'))), 1)
        self.assertIn('Put the icons in', out)

        self.assertIn('current', self.run_main('upgrade'))
        self.assertIn('already shows', self.run_main('install'))

        # A Herdr App update changed its Spaces: upgrade rebuilds from it, the layout stays.
        layout = self.layout.read_bytes()
        shipped = self.app/'mods/spaces/main.js'
        shipped.write_text(shipped.read_text().replace('const RAIL_CELL = 32;', 'const RAIL_CELL = 34;'))
        self.assertIn('rebuilt', self.run_main('upgrade'))
        self.assertIn('const RAIL_CELL = 34;', (self.dest/'main.js').read_text())
        self.assertEqual(self.layout.read_bytes(), layout)
        self.assertEqual(len(list(self.app.glob('spaces-with-icons.before-*.bak'))), 1)

        out = self.run_main('uninstall')
        self.assertEqual(json.loads(self.layout.read_text()), sidebar())
        self.assertFalse(self.dest.exists())
        self.assertEqual(len(list(self.app.glob('spaces-with-icons.removed-*.bak'))), 1)
        self.assertTrue((self.app/'space-icons').is_dir())

    def test_a_spaces_mod_with_windows_line_endings(self):
        self.run_main('install')
        built = (self.dest/'main.js').read_bytes()
        self.run_main('uninstall')
        shipped = self.app/'mods/spaces/main.js'
        shipped.write_bytes(shipped.read_bytes().replace(b'\n', b'\r\n'))
        self.run_main('install')
        # The same mod but for the line that names the shipped file's hash.
        self.assertEqual((self.dest/'main.js').read_bytes().split(b'\n', 1)[1], built.split(b'\n', 1)[1])
        self.assertIn('current', self.run_main('upgrade'))

    def test_a_failed_check_changes_nothing(self):
        before = self.layout.read_bytes()
        with self.assertRaisesRegex(ValueError, 'boom'):
            self.run_main('install', fail=True)
        self.assertFalse(self.dest.exists())
        self.assertEqual(self.layout.read_bytes(), before)
        self.assertEqual([p.name for p in self.app.iterdir() if p.name not in ('mods', 'layouts')], [])

        self.run_main('install')
        main = (self.dest/'main.js').read_bytes()
        shipped = self.app/'mods/spaces/main.js'
        shipped.write_text(shipped.read_text() + '\n// newer\n')
        with self.assertRaisesRegex(ValueError, 'boom'):
            self.run_main('upgrade', fail=True)
        self.assertEqual((self.dest/'main.js').read_bytes(), main)

    def test_an_unknown_spaces_mod_leaves_everything_alone(self):
        shipped = self.app/'mods/spaces/main.js'
        shipped.write_text(shipped.read_text().replace('spaceAvatar(w.name)', 'mark(w)'))
        before = self.layout.read_bytes()
        with self.assertRaisesRegex(ValueError, 'newer than'):
            self.run_main('install')
        self.assertEqual((self.checked, self.layout.read_bytes(), self.dest.exists()), ([], before, False))

    def test_a_folder_not_ours_is_not_replaced(self):
        self.dest.mkdir()
        (self.dest/'main.js').write_text('// mine\n')
        for action in ('install', 'upgrade'):
            with self.subTest(action), self.assertRaisesRegex(ValueError, 'not made by'):
                self.run_main(action)
        self.run_main('uninstall')
        self.assertEqual((self.dest/'main.js').read_text(), '// mine\n')

    def test_builtin_layouts_are_refused(self):
        with self.assertRaisesRegex(ValueError, 'personal layout'):
            self.run_main('install', '--layout', 'main')

    def test_upgrade_without_an_install(self):
        self.assertIn('Nothing of this mod is installed', self.run_main('upgrade'))


if __name__ == '__main__':
    unittest.main()
