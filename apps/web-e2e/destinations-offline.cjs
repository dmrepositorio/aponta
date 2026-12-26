// Exclusivo do E2E local. Nenhuma chamada à API do GitHub sai do processo.
const assert = require('node:assert/strict');
const original = globalThis.fetch;
const generated = new Map();
globalThis.fetch = async (input, options) => {
  const url = new URL(input.url ?? input);
  if (url.hostname !== 'api.github.com') return original(input, options);
  const login = 'dmrepositorio';
  const name = 'snk-java-fiscal-acoffline';
  const owner = { login };
  if (url.pathname === '/app/installations/42')
    return Response.json({
      id: 42,
      app_id: 1,
      account: { login, type: 'Organization' },
      suspended_at: null,
      repository_selection: 'all',
    });
  if (url.pathname === '/app/installations/42/access_tokens') {
    const permissions = JSON.parse(options.body).permissions;
    if (permissions.repository_creation === 'write') {
      assert.deepEqual(permissions, {
        contents: 'read',
        repository_creation: 'write',
      });
      return Response.json(
        {
          token: 'offline-create',
          permissions: { ...permissions, metadata: 'read' },
        },
        { status: 201 },
      );
    }
    assert.deepEqual(JSON.parse(options.body).permissions, {
      metadata: 'read',
    });
    return Response.json(
      {
        token: 'offline',
        permissions: { metadata: 'read' },
      },
      { status: 201 },
    );
  }
  const template = {
    owner,
    name: 'template-teste',
    id: 123,
    archived: false,
    is_template: true,
  };
  if (url.pathname === '/repos/dmrepositorio/template-teste/generate') {
    assert.equal(
      new Headers(options.headers).get('authorization'),
      'Bearer offline-create',
    );
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload, {
      owner: login,
      name: payload.name,
      private: true,
      include_all_branches: false,
    });
    const key = '/repos/' + login + '/' + payload.name;
    const repo = {
      id: 5001 + generated.size,
      owner,
      name: payload.name,
      private: true,
      visibility: 'private',
      disabled: false,
      has_issues: true,
      is_template: false,
      archived: false,
      created_at: new Date().toISOString(),
      template_repository: template,
    };
    if (generated.has(key)) repo.id = -1;
    generated.set(key, repo);
    // A primeira resposta se perde depois que o GitHub já criou o repositório.
    if (payload.name === 'teste-acoffline-acoffline')
      throw new Error('Resposta interrompida');
    return Response.json(repo, { status: 201 });
  }
  assert.equal(
    new Headers(options.headers).get('authorization'),
    'Bearer offline',
  );
  if (generated.has(url.pathname))
    return Response.json(generated.get(url.pathname));
  if (url.pathname === '/installation/repositories')
    return Response.json({
      total_count: 4 + generated.size,
      repositories: [
        template,
        ...generated.values(),
        {
          owner,
          name,
          archived: false,
          private: true,
          visibility: 'private',
          disabled: false,
          has_issues: true,
          is_template: false,
        },
        { owner, name: 'snk-java-fiscal-xyz', archived: false },
        { owner, name: 'snk-java-acoffline', archived: true },
      ],
    });
  assert.fail('Rota inesperada na consulta de repositórios');
};
