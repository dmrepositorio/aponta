// Precarregado apenas por scripts/e2e_github_offline.sh. Nunca carregado pelo produto.
const assert = require('node:assert/strict');
const originalFetch = globalThis.fetch;
let issueCount = 0;
globalThis.fetch = async (input, options) => {
  const url = new URL(input.url ?? input);
  if (url.hostname !== 'api.github.com') return originalFetch(input, options);
  assert.equal(options.method, 'POST');
  const payload = JSON.parse(options.body);
  if (url.pathname === '/app/installations/456/access_tokens') {
    assert.deepEqual(payload.repositories, ['aponta']);
    assert.deepEqual(payload.permissions, { issues: 'write' });
    return Response.json(
      {
        token: 'offline',
        repositories: [{ full_name: 'dmrepositorio/aponta' }],
        permissions: { issues: 'write' },
      },
      { status: 201 },
    );
  }
  assert.equal(url.pathname, '/repos/dmrepositorio/aponta/issues');
  assert.equal(
    new Headers(options.headers).get('Authorization'),
    'Bearer offline',
  );
  assert.deepEqual(payload, {
    title: 'Título de teste',
    body: 'Texto de teste',
  });
  issueCount++;
  return Response.json({ number: 12344 + issueCount }, { status: 201 });
};
