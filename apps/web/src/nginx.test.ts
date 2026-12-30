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
    expect(allowed.test('api_upstream')).toBe(false);
    expect(allowed.test('request_uri')).toBe(false);
    expect(rendered).toContain('resolver 127.0.0.11 valid=1s ipv6=off;');
    expect(rendered).toContain(`set $api_upstream ${host}:4567;`);
    for (const location of ['/api/', '^~ /uploads/']) {
      const block = rendered.split(`location ${location} { `)[1]?.split('}')[0];
      expect(block).toContain('proxy_pass http://$api_upstream$request_uri;');
      expect(block).toContain('proxy_set_header Host $host;');
      expect(block).toContain(
        'proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
      );
    }
  },
);

it('reserva o espaço do multipart apenas no envio de anexos de chamados', () => {
  const route = template
    .split('location ~ ^/api/tickets/[^/]+/attachments/?$ {')[1]
    ?.split('}')[0];
  expect(route).toContain('client_max_body_size 26m;');
  expect(route).toContain('proxy_pass http://$api_upstream$request_uri;');
});
