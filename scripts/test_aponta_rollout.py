"""Contratos do deploy. O CI também exercita Compose/Nginx com tráfego real."""
import json
import os
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import aponta_rollout as slots

OLD = 'a' * 40
NEW = 'b' * 40
BASE = 'http://127.0.0.1:8090'
CANDIDATE = 'http://127.0.0.1:40802'


class RolloutTests(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.active = 'server { listen 3000; }'
        self.failure = None

    def execute(self, *args, **kwargs):
        command = list(args[0])
        env = kwargs['env']
        self.events.append(('command', command, env.get('APONTA_TAG')))
        output = ''
        if 'cat' in command:
            output = self.active
        elif 'port' in command:
            output = '127.0.0.1:40802\n'
        elif 'exec' in command:
            self.events.append(('reload', command[-1]))
        if self.failure == 'worker' and command[-1] == 'api' and env.get('APONTA_TAG') == NEW:
            return subprocess.CompletedProcess(command, 1, '', 'falha do executor')
        return subprocess.CompletedProcess(command, 0, output, '')

    def verify(self, base, sha):
        self.events.append(('verify', base, sha))
        return [{'name': 'probe', 'ok': not (base == self.failure and sha == NEW)}]

    def deploy(self, legacy=False):
        with patch('subprocess.run', side_effect=self.execute):
            return slots.rollout(['docker', 'compose', '-p', 'test', '-f', 'docker-compose.yml'],
                                 {'APONTA_TAG': NEW}, NEW, OLD, BASE, self.verify, legacy)

    def test_prepare_before_switch_and_never_recreate_the_front_door(self):
        checks = self.deploy()
        self.assertTrue(checks and checks[0]['ok'])
        sequence = [item[0] for item in self.events if item[0] != 'command']
        self.assertEqual(sequence, ['verify', 'reload', 'verify', 'verify'])
        self.assertIn(('verify', CANDIDATE, NEW), self.events)
        commands = [event[1] for event in self.events if event[0] == 'command']
        self.assertEqual(sum(cmd[-1] == 'migrate' for cmd in commands), 1)
        for cmd in commands:
            if 'up' in cmd:
                self.assertNotIn('web', cmd)
                self.assertNotIn('postgres', cmd)
                self.assertIn('--no-deps', cmd)

    def test_bad_candidate_never_changes_routing(self):
        self.failure = CANDIDATE
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertFalse(any(event[0] == 'reload' for event in self.events))

    def test_failed_check_after_switch_recovers_previous_route(self):
        self.failure = BASE
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertEqual([e for e in self.events if e[0] != 'command'][-2:], [('reload', self.active), ('verify', BASE, OLD)])

    def test_worker_failure_restores_old_worker_and_route(self):
        self.failure = 'worker'
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertTrue(any(e[0] == 'command' and e[1][-1] == 'api' and e[2] == OLD for e in self.events))
        self.assertEqual([e for e in self.events if e[0] == 'verify'][-1], ('verify', BASE, OLD))

    def test_historical_image_without_http_only_never_starts_a_second_scheduler(self):
        self.active = '# aponta-slot blue\nserver {}'
        self.assertTrue(self.deploy(legacy=True))
        services = [e[1][-1] for e in self.events if e[0] == 'command' and 'up' in e[1]]
        self.assertIn('api', services)
        self.assertIn('web-green', services)
        self.assertFalse(any(service.startswith('api-') for service in services))


    def test_restore_route_even_if_recovering_executor_fails(self):
        original = self.execute

        def fail_both(*args, **kwargs):
            result = original(*args, **kwargs)
            if args[0][-1] == 'api':
                result.returncode = 1
            return result

        self.execute = fail_both
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertEqual([e for e in self.events if e[0] != 'command'][-2:], [('reload', self.active), ('verify', BASE, OLD)])

    def test_retry_after_interruption_restores_route_before_reusing_slot(self):
        from tempfile import TemporaryDirectory
        original = self.verify

        def interrupt(url, version):
            if url == BASE and version == NEW:
                raise KeyboardInterrupt()
            return original(url, version)

        with TemporaryDirectory() as directory, patch('subprocess.run', side_effect=self.execute):
            journal = Path(directory) / 'pending.json'
            args = (['docker', 'compose'], {}, NEW, OLD, BASE)
            self.assertIn('journal', slots.rollout.__code__.co_varnames)
            with self.assertRaises(KeyboardInterrupt):
                slots.rollout(*args, interrupt, journal=journal)
            self.assertTrue(journal.exists())
            self.events.clear()
            slots.rollout(*args, original, journal=journal)
            self.assertEqual(self.events[1], ('reload', self.active))
            self.assertEqual(self.events[2], ('verify', BASE, OLD))

    def test_repair_broken_active_version_without_stopping_it(self):
        self.verify = lambda url, sha: [{'ok': sha == NEW}]
        self.assertTrue(self.deploy())

    def test_legacy_to_legacy_rollback_refuses_to_replace_live_api(self):
        self.active = '# aponta-slot blue legacy\nserver {}'
        with self.assertRaises(ValueError):
            self.deploy(legacy=True)
        self.assertFalse(any(e[0] == 'command' and 'up' in e[1] for e in self.events))


    def test_regression_after_executor_restart_restores_all_services(self):
        def verify(url, version):
            if url == BASE and version == NEW and any(
                e[0] == 'command' and e[1][-1] == 'api' for e in self.events
            ):
                return [{'ok': False}]
            return [{'ok': True}]

        self.verify = verify
        with self.assertRaises(ValueError):
            self.deploy()
        restored = [e[1][-1] for e in self.events if e[0] == 'command' and 'up' in e[1] and e[2] == OLD]
        self.assertCountEqual(restored, ['api', 'storybook'])
        self.assertIn(('reload', self.active), self.events)


    def test_incomplete_http_or_invalid_json_triggers_restoration(self):
        from http.client import IncompleteRead
        import aponta_release as release

        def incomplete(_):
            raise IncompleteRead(b'{"status"')

        for fetch in (incomplete, lambda _: (200, 'null'), lambda _: (200, '[]')):
            with self.subTest(fetch=fetch):
                self.events.clear()

                def probe(url, version):
                    if url == BASE and version == NEW:
                        return release.smoke(version, fetch)
                    return [{'ok': True}]

                self.verify = probe
                with self.assertRaises(Exception) as failure:
                    self.deploy()
                self.assertIn(('reload', self.active), self.events)
                self.assertIsInstance(failure.exception, ValueError)

    def test_unexpected_probe_error_still_recovers_previous_route(self):
        def probe(url, version):
            if url == BASE and version == NEW:
                raise RuntimeError('probe failed')
            return [{'ok': True}]

        self.verify = probe
        with self.assertRaises(Exception) as failure:
            self.deploy()
        self.assertIn(('reload', self.active), self.events)
        self.assertIsInstance(failure.exception, ValueError)


class ComposeContract(unittest.TestCase):
    def test_candidate_services_are_isolated_and_share_uploads(self):
        root = Path(__file__).resolve().parents[1]
        overlay = root / 'scripts/slots.yml'
        self.assertTrue(overlay.exists())
        config = subprocess.check_output(
            ['docker', 'compose', '-p', 'test-rollout', '--env-file', os.devnull,
             '-f', 'docker-compose.yml', '-f', str(overlay), 'config', '--format', 'json'],
            env={**os.environ, 'APONTA_ENV_FILE': os.devnull}, cwd=root)
        services = json.loads(config)['services']
        for slot in ('blue', 'green'):
            api, web = services['api-' + slot], services['web-' + slot]
            self.assertEqual(api['volumes'], services['api']['volumes'])
            self.assertEqual(api['environment']['APONTA_HTTP_ONLY'], 'true')
            self.assertFalse(api.get('ports'))
            self.assertFalse(api.get('depends_on'))
            self.assertEqual(web['ports'][0]['host_ip'], '127.0.0.1')
            self.assertNotIn('published', web['ports'][0])
            self.assertEqual(web['environment']['API_HOST'], 'api-' + slot)
            self.assertFalse(web.get('depends_on'))


class ReleaseContract(unittest.TestCase):
    def test_existing_release_uses_slots_and_records_only_verified_commit(self):
        from tempfile import TemporaryDirectory
        import aponta_release as release
        with TemporaryDirectory() as folder:
            home = Path(folder)
            (home / '.env.prod').write_text('WEB_PORT=8090\n')
            release.mark_deployed(home, 'production', OLD)
            with patch.object(release, 'export_release'), patch.object(release, 'ordering_errors', return_value=[]), \
                    patch.object(release, 'image_ids', return_value={'api': 'present'}), \
                    patch.object(release, 'up') as replace_all, patch.object(release, 'wait_and_smoke', return_value=[{'ok': False}]), \
                    patch.object(slots, 'rollout', side_effect=ValueError('failed candidate')) as switch:
                result = release.deploy(home, home, home, NEW, False)
                replace_all.assert_not_called()
                switch.assert_called_once()
                self.assertEqual(result, 1)
                self.assertEqual(release.deployed(home, 'production'), OLD)

    def test_required_check_exercises_continuous_http(self):
        ci = (Path(__file__).resolve().parents[1] / '.github/workflows/ci.yml').read_text()
        self.assertIn('python3 scripts/check_rollout_docker.py', ci.split('  testes-web:')[0])

    def test_repair_of_same_legacy_sha_does_not_duplicate_scheduler(self):
        from tempfile import TemporaryDirectory
        import aponta_release as release
        with TemporaryDirectory() as folder:
            home = Path(folder)
            (home / '.env.prod').write_text('WEB_PORT=8090\n')
            release.mark_deployed(home, 'production', OLD)
            seen = []

            def invoke(cmd, **kwargs):
                seen.append(cmd)
                return subprocess.CompletedProcess(cmd, 0, '# aponta-slot blue legacy\nserver {}', '')

            with patch.object(release, 'export_release'), patch.object(release, 'image_ids', return_value={'api': 'present'}), \
                    patch.object(release, 'smoke', return_value=[{'ok': False}]), \
                    patch.object(release, 'wait_and_smoke', return_value=[{'ok': False}]), \
                    patch('subprocess.run', side_effect=invoke):
                self.assertEqual(release.deploy(home, home, home, OLD, False), 1)
            self.assertFalse(any('up' in cmd or 'run' in cmd for cmd in seen))
