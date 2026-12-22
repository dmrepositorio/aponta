"""Start an isolated HTTP pair and gracefully reload the existing Nginx listener."""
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


def gateway(slot):
    # Docker DNS is consulted again if the selected frontend is restarted.
    return f"""# aponta-slot {slot}
server {{
    listen 3000;
    resolver 127.0.0.11 valid=5s ipv6=off;
    location / {{
        set $frontend web-{slot}:3000;
        proxy_pass http://$frontend;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header Connection "";
        proxy_next_upstream off;
    }}
}}
"""


def rollout(compose, env, sha, current, base, verify, legacy=False):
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
        checks = verify(url, version)
        if not checks or not all(item['ok'] for item in checks):
            raise ValueError(f'Smoke failed for {version} at {url}: {checks}')
        return checks

    def install(config, template):
        command('exec', '-T', 'web', 'sh', '-ec', INSTALL, 'nginx-switch', config, template)

    previous = command('exec', '-T', 'web', 'cat', CONF)
    template = command('exec', '-T', 'web', 'cat', TEMPLATE)
    active = re.match(r'^# aponta-slot (blue|green)\n', previous)
    slot = 'green' if active and active[1] == 'blue' else 'blue'
    check(base, current)
    if legacy and not active:
        raise ValueError('Historical rollback requires an isolated active pair')

    command('run', '--rm', '--no-deps', '-T', 'migrate')
    switched = worker_changed = False
    try:
        if legacy:
            # Images from before slots always schedule jobs and web points at "api".
            worker_changed = True
            start('api')
        else:
            start('api-' + slot)
        web = 'web-' + slot
        start(web)
        address = command('port', web, '3000').strip()
        if not re.fullmatch(r'127\.0\.0\.1:\d+', address):
            raise ValueError('Candidate must be reachable on loopback only')
        check('http://' + address, sha)
        start('storybook')
        switched = True
        install(gateway(slot), gateway(slot))
        checks = check(base, sha)
        if not legacy:
            worker_changed = True
            start('api')
        return checks
    except (ValueError, OSError):
        if worker_changed:
            start('api', current)
        if switched:
            install(previous, template)
        check(base, current)
        raise
