import { expect, it } from 'vitest';
import dockerfile from '../Dockerfile?raw';
import template from '../nginx.conf?raw';

const production = dockerfile.split(' AS production')[1].split('FROM ')[0];

it.each(['api', 'api-blue', 'api-green'])(
  'direciona API e uploads ao mesmo destino %s sem alterar variáveis do nginx',
  (host) => {
    const filter = production.match(/^ENV NGINX_ENVSUBST_FILTER=(.+)$/m)?.[1];
    expect(filter).toBeTruthy();
    const allowed = new RegExp(filter!);
    const defaultHost = production.match(/^ENV API_HOST=(\S+)/m)?.[1];
    expect(defaultHost).toBe('api');
    const variables = {
      API_HOST: host === 'api' ? defaultHost : host,
      API_PORT: '4567',
    };
    let rendered = template.replace(/\s+/g, ' ');
    for (const [key, value] of Object.entries(variables)) {
      if (allowed.test(key))
        rendered = rendered.replaceAll('${' + key + '}', value ?? '');
    }
    expect(allowed.test('host')).toBe(false);
    expect(allowed.test('uri')).toBe(false);
    expect(rendered).toContain('proxy_set_header Host $host;');
    expect(rendered).toContain('try_files $uri $uri/ /index.html;');
    expect(rendered).toContain(
      'location /api/ { proxy_pass http://' + host + ':4567/api/;',
    );
    expect(rendered).toContain(
      'location ^~ /uploads/ { proxy_pass http://' + host + ':4567/uploads/;',
    );
  },
);
