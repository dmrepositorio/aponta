"""Start an isolated HTTP pair and gracefully reload the existing Nginx listener."""
import json
import os
from pathlib import Path
import re
import subprocess

OVERLAY = Path(__file__).with_name('slots.yml').resolve()
CONF = '/etc/nginx/conf.d/default.conf'
TEMPLATE = '/etc/nginx/templates/default.conf.template'

# Keep the running configuration and the template used on Docker restart in sync.
# nginx -t never stops existing workers. A failed reload also goes through restore.
INSTALL = """
printf '%s' "$1" > /etc/nginx/conf.d/default.next
mv /etc/nginx/conf.d/default.next /etc/nginx/conf.d/default.conf
nginx -t
printf '%s' "$2" > /etc/nginx/templates/default.next
mv /etc/nginx/templates/default.next /etc/nginx/templates/default.conf.template
nginx -s reload
"""


def gateway(slot, legacy=False):
    # Docker DNS is consulted again if the selected frontend is restarted.
    return f"""# aponta-slot {slot} {"legacy" if legacy else "http"}
server {{
    listen 3000;
    resolver 127.0.0.11 valid=5s ipv6=off;
    set $frontend web-{slot}:3000;
    location / {{
        proxy_pass http://$frontend;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header Connection "";
        proxy_next_upstream off;

        # Match apps/web/nginx.conf: allow multipart framing for a 25 MB file.
        location ~ ^/api/tickets/[^/]+/attachments/?$ {{
            client_max_body_size 26m;
            proxy_pass http://$frontend;
        }}
    }}
}}
"""


def rollout(compose, env, sha, current, base, verify, legacy=False, journal=None):
    """Never recreate web, Postgres or the active pair. Only api runs scheduled tasks."""
    project = [*compose, '-f', str(OVERLAY)]

    def command(*args, version=sha):
        result = subprocess.run([*project, *args], capture_output=True, text=True,
                                env={**os.environ, **env, 'APONTA_TAG': version, 'APONTA_COMMIT': version})
        if result.returncode:
            raise ValueError(f'Compose {args[0]} failed: ' + (result.stderr or result.stdout)[-600:])
        return result.stdout

    def start(service, version=sha):
        command('up', '-d', '--no-build', '--no-deps', '--wait', '--wait-timeout', '120',
                '--force-recreate', service, version=version)

    def check(url, version):
        # Every operational probe failure must enter the compensation path.
        try:
            checks = verify(url, version)
            passed = bool(checks) and all(item['ok'] for item in checks)
        except Exception as error:
            raise ValueError(f'Probe failed at {url}: {error}') from error
        if not passed:
            raise ValueError(f'Smoke failed for {version} at {url}: {checks}')
        return checks

    def install(config, template):
        command('exec', '-T', 'web', 'sh', '-ec', INSTALL, 'nginx-switch', config, template)

    def remember(state):
        if journal:
            journal.parent.mkdir(parents=True, exist_ok=True)
            temporary = journal.with_suffix('.tmp')
            temporary.write_text(json.dumps(state))
            temporary.replace(journal)

    def restore(state):
        failures = []
        # A broken worker must not prevent recovery of the HTTP listener.
        actions = []
        if state['worker']:
            actions.append(lambda: start('api', current))
        if state['switched']:
            actions.append(lambda: install(state['config'], state['template']))
        actions.append(lambda: check(base, current))
        if state['storybook']:
            actions.append(lambda: start('storybook', current))
        for action in actions:
            try:
                action()
            except (ValueError, OSError) as error:
                failures.append(str(error))
        if failures:
            raise ValueError('Rollback incomplete: ' + ' | '.join(failures))
        if journal:
            journal.unlink(missing_ok=True)

    # The host lock is held. If the process stopped before the commit marker,
    # undo its unfinished switch before touching either slot.
    if journal and journal.exists():
        pending = json.loads(journal.read_text())
        if pending['from'] == current:
            restore(pending)
        elif pending['to'] == current:
            journal.unlink()
        else:
            raise ValueError('Pending switch conflicts with the recorded deployment')

    previous = command('exec', '-T', 'web', 'cat', CONF)
    template = command('exec', '-T', 'web', 'cat', TEMPLATE)
    active = re.match(r'^# aponta-slot (blue|green)( legacy| http)?\n', previous)
    slot = 'green' if active and active[1] == 'blue' else 'blue'
    if legacy and (not active or active[2] == ' legacy'):
        raise ValueError('Historical rollback requires an isolated active pair')

    command('run', '--rm', '--no-deps', '-T', 'migrate')
    state = {'config': previous, 'template': template, 'from': current, 'to': sha,
             'switched': False, 'worker': False, 'storybook': False}
    try:
        if legacy:
            # Images from before slots always schedule jobs and web points at "api".
            state['worker'] = True
            remember(state)
            start('api')
        else:
            start('api-' + slot)
        web = 'web-' + slot
        start(web)
        address = command('port', web, '3000').strip()
        if not re.fullmatch(r'127\.0\.0\.1:\d+', address):
            raise ValueError('Candidate must be reachable on loopback only')
        check('http://' + address, sha)
        state['storybook'] = True
        remember(state)
        start('storybook')
        state['switched'] = True
        remember(state)
        route = gateway(slot, legacy)
        install(route, route)
        checks = check(base, sha)
        if not legacy:
            state['worker'] = True
            remember(state)
            start('api')
            checks = check(base, sha)
        return checks
    except (ValueError, OSError) as error:
        try:
            restore(state)
        except (ValueError, OSError) as recovery:
            raise ValueError(f'{error}; {recovery}') from error
        raise
