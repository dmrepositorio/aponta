"""Exercise the actual runner commands with no credentials or network."""
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / '.github/workflows'


class RunnerTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.calls = self.folder / 'calls'
        self.env = {
            'GITHUB_ACTIONS': 'true', 'RUNNER_ENVIRONMENT': 'github-hosted',
            'PATH': str(self.folder) + os.pathsep + os.environ['PATH'],
            'RUNNER_TEMP': str(self.folder), 'DEPLOY_KEY': 'fake-key',
            'DEPLOY_USER': 'ci', 'DEPLOY_HOST': 'example.invalid', 'DEPLOY_SHA': 'a' * 40,
        }

    def stub(self, name, body):
        executable = self.folder / name
        executable.write_text('#!/bin/bash\nset -eu\n' + textwrap.dedent(body))
        executable.chmod(0o700)

    def run_step(self, source, **options):
        return subprocess.run(['bash', '-eo', 'pipefail', '-c', source], cwd=self.folder,
                              env={**self.env, **options}, text=True, capture_output=True, timeout=5)

    def deploy_command(self):
        job = (WORKFLOWS / 'deploy.yml').read_text().split('  production:\n')[1].split('  close-issues:')[0]
        self.assertIn('run: |', job, 'Use retry on TCP connect only')
        return textwrap.dedent(job.split('run: |', 1)[1].split('\n\n  # Depois')[0])

    def test_disconnect_does_not_replay_deployment(self):
        command = self.deploy_command()
        self.stub('ssh', """
            echo "$*" >> calls
            test -z "${DEPLOY_KEY:-}"
            if [[ "$*" == *" -N "* || "$*" == *" -O exit "* ]]; then exit 0; fi
            cat > remote
            exit 255
        """)
        result = self.run_step(command)
        self.assertEqual(result.returncode, 255, result.stderr)
        self.assertIn('title=A publicação falhou', result.stdout)
        calls = self.calls.read_text().splitlines()
        # Abrir a conexão, publicar uma única vez e fechar.
        self.assertEqual(len(calls), 3)
        self.assertNotIn(self.env['DEPLOY_SHA'], calls[0] + calls[2])
        args = [calls[1]]
        for option in ['ConnectTimeout=15', 'BatchMode=yes', 'IdentitiesOnly=yes', 'ControlMaster=no']:
            self.assertIn(option, args[0])
        self.assertNotIn('fake-key', '\n'.join(calls) + result.stdout + result.stderr)
        self.assertIn(self.env['DEPLOY_SHA'], args[0])
        subprocess.run(['bash', '-n', self.folder / 'remote'], check=True)
        self.assertEqual((self.folder / 'remote').read_text().count('aponta_release.py'), 1)
        self.assertFalse(any(path.is_dir() for path in self.folder.iterdir()))

    def test_connection_failure_is_retried_with_waits_and_never_deploys(self):
        command = self.deploy_command()
        self.stub('ssh', 'echo "$*" >> calls; exit 255')
        self.stub('sleep', 'echo "$1" >> waits')
        result = self.run_step(command)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn('title=Não conectou', result.stdout)
        self.assertNotIn('title=A publicação falhou', result.stdout)
        attempts = [call for call in self.calls.read_text().splitlines() if ' -N ' in call]
        self.assertEqual(len(attempts), 5)
        self.assertNotIn(self.env['DEPLOY_SHA'], self.calls.read_text())
        self.assertEqual((self.folder / 'waits').read_text().split(), ['15', '30', '60', '120'])

    def test_deploys_after_a_transient_connection_failure(self):
        command = self.deploy_command()
        self.stub('ssh', """
            echo "$*" >> calls
            if [[ "$*" == *" -N "* && $(wc -l < calls) -eq 1 ]]; then exit 255; fi
            if [[ "$*" == *bash* ]]; then cat >/dev/null; fi
        """)
        self.stub('sleep', ':')
        result = self.run_step(command)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls.read_text().count(self.env['DEPLOY_SHA']), 1)

    def test_refuse_invalid_sha_and_verify_configured_host(self):
        command = self.deploy_command()
        self.stub('ssh', 'echo "$*" >> calls; cat >/dev/null')
        self.assertNotEqual(self.run_step(command, DEPLOY_SHA='bad; exit 0').returncode, 0)
        self.assertFalse(self.calls.exists())
        result = self.run_step(command, DEPLOY_KNOWN_HOSTS='[example.invalid]:2000 ssh-ed25519 fake')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('StrictHostKeyChecking=yes', self.calls.read_text())

    def test_browser_installation_is_bounded_and_propagates_failure(self):
        ci = (WORKFLOWS / 'ci.yml').read_text().split('  e2e:\n')[1]
        self.assertIn('runs-on: ubuntu-24.04', ci)
        self.assertIn('bash scripts/install_ci_browser.sh', ci)
        self.stub('pnpm', """
            echo "$*" >> calls
            if [ "$(wc -l < calls)" -lt "$SUCCESS_AT" ]; then exit 17; fi
        """)
        self.stub('sleep', 'exit 0')
        self.stub('sudo', '''
            echo "$*" >> admin
            if [[ $1 == tee ]]; then cat >> apt-settings; fi
        ''')
        command = 'bash ' + str(ROOT / 'scripts/install_ci_browser.sh')
        result = self.run_step(command, SUCCESS_AT='2')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls.read_text().splitlines(), ['exec playwright install --with-deps chromium'] * 2)
        self.assertIn('Dir::Etc::sourceparts "-";', (self.folder / 'apt-settings').read_text())
        self.assertIn('rm -f -- /etc/apt/apt.conf.d/99aponta-playwright',
                      (self.folder / 'admin').read_text().splitlines()[-1])
        self.calls.unlink()
        result = self.run_step(command, SUCCESS_AT='4')
        self.assertEqual(result.returncode, 17, result.stderr)
        self.assertEqual(len(self.calls.read_text().splitlines()), 3)
        self.assertEqual((self.folder / 'admin').read_text().count('rm -f --'), 2)
        self.assertEqual(self.run_step(command, RUNNER_ENVIRONMENT='self-hosted').returncode, 2)

    def test_deadline_notifications_run_even_without_pull_requests(self):
        ci = (WORKFLOWS / 'ci.yml').read_text()
        self.assertIn('node scripts/flag-deadlines.mjs', ci)
        daily = (WORKFLOWS / 'flag-deadlines.yml').read_text()
        self.assertIn('schedule:', daily)
        self.assertIn('node scripts/flag-deadlines.mjs', daily)
        self.assertNotIn('write', daily)
