"""Build both packages and install them the way a person would, in a throwaway home."""
import importlib.util
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def module(name):
    spec = importlib.util.spec_from_file_location(name, ROOT/f'{name}.py')
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


build = module('build')
NAME, VERSION = build.NAME, build.version()
LAYOUT = {'id': 'root', 'type': 'row', 'children': [{'id': 'sidebar', 'type': 'column', 'children': [
    {'type': 'block', 'id': 'spaces', 'content': {'mod': 'spaces'}},
    {'type': 'block', 'id': 'agents', 'content': {'mod': 'agents-with-usage'}}]}]}


class Packages(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix='package tests ')
        self.addCleanup(tmp.cleanup)
        self.tmp, self.home = Path(tmp.name), Path(tmp.name)/'home'
        self.app = self.home/'.config/herdr-app'
        # A herdr-app that shows the layout "mine" and passes every check.
        self.asked = self.tmp/'asked'
        fake = self.tmp/'herdr-app'
        fake.write_text(f'#!/bin/sh\necho "$1" >> {shlex.quote(str(self.asked))}\n'
                        '[ "$1" = status ] && echo \'{"layout": "mine"}\'\nexit 0\n')
        fake.chmod(0o755)
        self.env = {k: v for k, v in os.environ.items() if not k.startswith(('XDG_', 'HERDR_', 'HC_'))}
        self.env.update(HOME=str(self.home), HERDR_APP_BIN=str(fake))

    def run_(self, *command):
        return subprocess.run([str(c) for c in command], env=self.env, capture_output=True, text=True)

    def herdr(self):
        """Herdr's home as it is after its first start, on a personal layout."""
        shutil.copytree(ROOT/'tests/fixtures/spaces-0.1.18', self.app/'mods/spaces')
        (self.app/'layouts').mkdir()
        (self.app/'layouts/mine.json').write_text(json.dumps(LAYOUT))

    def test_payload_exists(self):
        self.assertEqual([name for name in build.PAYLOAD if not (ROOT/name).is_file()], [])

    def test_pyz_installs_and_upgrades_for_one_user(self):
        pyz, copy = build.build_pyz(self.tmp), self.home/'.local/share'/NAME
        self.assertIn(f'{NAME} {VERSION}', self.run_(sys.executable, pyz, '--version').stdout)
        self.assertFalse(self.home.exists())  # asking is not installing
        first = self.run_(sys.executable, pyz)
        self.assertEqual((first.returncode, first.stdout.splitlines()[0]), (0, f'{NAME} {VERSION} is in {copy}'))
        self.assertIn('Nothing of this mod is installed', first.stdout)
        self.assertEqual(sorted(str(p.relative_to(copy)) for p in copy.rglob('*') if p.is_file()),
                         sorted(build.PAYLOAD + ['.release.json']))

        self.herdr()
        done = self.run_(sys.executable, pyz, 'install')
        self.assertEqual((done.returncode, done.stderr), (0, ''))
        mod = self.app/'mods/spaces-with-icons'
        self.assertEqual(sorted(p.name for p in mod.iterdir()), ['main.js', 'mod.json', 'space-icons.js'])
        block = json.loads((self.app/'layouts/mine.json').read_text())['children'][0]['children'][0]
        self.assertEqual(block['content'], {'mod': 'spaces-with-icons'})
        self.assertTrue((self.app/'space-icons').is_dir())
        self.assertEqual(self.asked.read_text().split(), ['status', 'check'])

        # The next release, run with no action, rebuilds what an earlier one made.
        main = mod/'main.js'
        main.write_text(main.read_text().replace(f'{NAME} {VERSION} ', f'{NAME} 0.0.1 ', 1))
        self.assertIn('Spaces with icons: rebuilt', self.run_(sys.executable, pyz).stdout)
        self.assertIn('Spaces with icons: current', self.run_(sys.executable, pyz).stdout)

    @unittest.skipUnless(shutil.which('dpkg-deb'), 'needs dpkg-deb')
    def test_deb_puts_the_installer_on_the_path_and_touches_no_home(self):
        deb = build.build_deb(self.tmp, 'Example Person <person@example.invalid>')
        listing = self.run_('dpkg-deb', '-c', deb).stdout
        self.assertNotIn('home', listing)
        self.assertTrue(all(' root/root ' in line for line in listing.splitlines()))
        self.assertEqual(self.run_('dpkg-deb', '-x', deb, self.tmp/'root').returncode, 0)
        share, command = self.tmp/'root/usr/share'/NAME, self.tmp/'root/usr/bin/herdr-space-icons'
        self.assertEqual(sorted(str(p.relative_to(share)) for p in share.rglob('*') if p.is_file()), sorted(build.PAYLOAD))
        self.assertEqual(self.run_(command, '--version').stdout, f'{NAME} {VERSION}\n')
        self.herdr()
        self.assertEqual(self.run_(command, 'install').returncode, 0)
        self.assertTrue((self.app/'mods/spaces-with-icons/main.js').is_file())
        self.assertFalse((self.home/'.local').exists())


if __name__ == '__main__':
    unittest.main()
