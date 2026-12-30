#!/usr/bin/env python3
"""Exercise a legacy cutover, rotation and rejected cutover on a disposable Compose project."""
import json
from pathlib import Path
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Event, Thread
import time
import urllib.error
import urllib.request

import aponta_release as release
from aponta_rollout import rollout

ROOT = Path(__file__).resolve().parents[1]
INITIAL, FIRST, SECOND, REJECTED = (letter * 40 for letter in 'abcd')

# Each web container gets its own writable template and generated configuration.
# The original web port must keep answering while the API behind it is replaced.
COMPOSE = r"""
services:
  postgres: &idle
    image: nginx:1.27-alpine
    command: ["sleep", "infinity"]
  storybook: *idle
  migrate:
    image: nginx:1.27-alpine
    command: ["true"]
  api:
    image: nginx:1.27-alpine
    environment:
      APONTA_COMMIT: ${APONTA_COMMIT}
    command:
      - /bin/sh
      - -ec
      - |
        mkdir -p /etc/nginx/templates
        cp /fixture/api.conf /etc/nginx/templates/default.conf.template
        exec /docker-entrypoint.sh nginx -g 'daemon off;'
    volumes:
      - ./api.conf:/fixture/api.conf:ro
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3001/api/health"]
      interval: 1s
      timeout: 2s
      retries: 10
  web:
    image: nginx:1.27-alpine
    environment:
      API_HOST: api
      API_PORT: "3001"
      APONTA_COMMIT: ${APONTA_COMMIT}
    ports:
      - "127.0.0.1::3000"
    volumes:
      - ./web.conf:/fixture/web.conf:ro
    command:
      - /bin/sh
      - -ec
      - |
        mkdir -p /etc/nginx/templates
        cp /fixture/web.conf /etc/nginx/templates/default.conf.template
        echo '{"commit":"${APONTA_COMMIT}"}' > /usr/share/nginx/html/version.json
        exec /docker-entrypoint.sh nginx -g 'daemon off;'
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/"]
      interval: 1s
      timeout: 2s
      retries: 10
"""

API = """
server {
    listen 3001;
    client_max_body_size 32m;
    location = /api/tickets/test/attachments { return 201; }
    default_type application/json;
    location = /api/health { return 200 '{"status":"ok"}'; }
    location = /api/version { return 200 '{"commit":"${APONTA_COMMIT}"}'; }
}
"""


def environment(sha):
    return {'APONTA_COMMIT': sha, 'APONTA_TAG': sha}


def verify(base, sha):
    # Nginx reloads asynchronously. A stale SHA is expected briefly on the public port.
    deadline = time.monotonic() + 5
    while True:
        checks = release.smoke(sha, release.http_fetch(base))
        if all(item['ok'] for item in checks) or time.monotonic() >= deadline:
            return checks
        time.sleep(0.1)


def require_version(base, sha):
    checks = verify(base, sha)
    if not all(item['ok'] for item in checks):
        raise AssertionError((base, sha, checks))
    return checks


def require_attachment_upload(base):
    # Exercise both Nginx layers with a full file plus multipart framing.
    body = (b'--aponta\r\nContent-Disposition: form-data; name="file"; filename="test.txt"\r\n'
            b'Content-Type: text/plain\r\n\r\n' + b'a' * (25 * 1024 * 1024) + b'\r\n--aponta--\r\n')
    for path, expected in [('/api/tickets/test/attachments', 201), ('/api/health', 413)]:
        request = urllib.request.Request(base + path, data=body, headers={
            'Content-Type': 'multipart/form-data; boundary=aponta',
        })
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                status = response.status
        except urllib.error.HTTPError as error:
            status = error.code
        if status != expected:
            raise AssertionError(f'{path}: expected {expected}, got {status}')


def monitor(base, stop, failures, samples):
    while not stop.is_set():
        for path in ('/', '/api/health'):
            try:
                with urllib.request.urlopen(base + path, timeout=2) as response:
                    body = response.read()
                    if response.status != 200 or not body:
                        raise ValueError(f'HTTP {response.status} or empty body')
                    if path == '/api/health' and json.loads(body)['status'] != 'ok':
                        raise ValueError('API unhealthy')
                samples[path] += 1
            except Exception as error:
                failures.append(f'{path}: {error}')
                return
        stop.wait(0.05)


def require_executor(compose, sha):
    # The public smoke goes through the HTTP-only candidate, not the worker.
    worker = release.run(*compose, 'exec', '-T', 'api', 'sh', '-ec',
                         'test "${APONTA_HTTP_ONLY:-false}" != true && echo "$APONTA_COMMIT"',
                         env=environment(sha))
    if worker.stdout.strip() != sha:
        raise AssertionError(f'Unexpected worker version: {worker.stdout!r}')


def exercise(compose, base, journal):
    current = INITIAL
    def interrupt(url, sha):
        checks = require_version(url, sha)
        if url == base and sha == FIRST:
            raise InterruptedSwitch()
        return checks

    class InterruptedSwitch(BaseException):
        pass

    # Interrupt after a real reload, before the worker and deployment record.
    try:
        rollout(compose, environment(FIRST), FIRST, current, base, interrupt, journal=journal)
    except InterruptedSwitch:
        if not journal.is_file():
            raise AssertionError('Missing recovery journal')
    else:
        raise AssertionError('The switch did not reach the injected interruption')
    require_version(base, FIRST)
    require_executor(compose, INITIAL)

    for sha in (FIRST, SECOND):
        checks = rollout(compose, environment(sha), sha, current, base, verify, journal=journal)
        if not checks or not all(item['ok'] for item in checks):
            raise AssertionError(checks)
        require_version(base, sha)
        require_executor(compose, sha)
        current = sha

    require_attachment_upload(base)

    # A candidate failure before cutover would give a false positive for rollback.
    switched = False

    def reject_live_candidate(url, sha):
        nonlocal switched
        checks = require_version(url, sha)
        if url == base and sha == REJECTED:
            switched = True
            return [{'name': 'injected failure after cutover', 'ok': False, 'detail': 'test'}]
        return checks

    try:
        rollout(compose, environment(REJECTED), REJECTED, current, base, reject_live_candidate)
    except ValueError:
        if not switched:
            raise
    else:
        raise AssertionError('Rejected deployment reported success')
    require_version(base, current)
    require_executor(compose, current)


def run_project(directory):
    project = 'test-aponta-rollout-' + secrets.token_hex(8)
    manifest = directory / 'docker-compose.yml'
    manifest.write_text(COMPOSE)
    (directory / 'api.conf').write_text(API)
    shutil.copyfile(ROOT / 'apps/web/nginx.conf', directory / 'web.conf')
    compose = ['docker', 'compose', '-p', project, '-f', str(manifest)]
    env = environment(INITIAL)
    try:
        release.run(*compose, 'up', '-d', '--wait', 'api', 'web', env=env)
        address = release.run(*compose, 'port', 'web', '3000', env=env).stdout.strip()
        if not address.startswith('127.0.0.1:'):
            raise AssertionError(f'Expected loopback port, received {address!r}')
        base = 'http://' + address
        require_version(base, INITIAL)
        failures, samples = [], {'/': 0, '/api/health': 0}
        stop = Event()
        worker = Thread(target=monitor, args=(base, stop, failures, samples))
        worker.start()
        try:
            exercise(compose, base, directory / "switch.json")
        finally:
            stop.set()
            worker.join()
            print('Continuous HTTP probes:', samples, failures)
        if failures or not all(samples.values()):
            raise AssertionError('Public port failed during rollout')
    except subprocess.CalledProcessError as error:
        print(error.stdout, error.stderr)
        raise
    finally:
        release.run(*compose, 'down', '--remove-orphans', '--volumes', env=env)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='test-aponta-rollout-') as workspace:
        run_project(Path(workspace))
