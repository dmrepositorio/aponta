// Exclusivo do E2E local. Nenhuma chamada à API do GitHub sai do processo.
const assert = require('node:assert/strict');
const original = globalThis.fetch;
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
    });
  if (url.pathname === '/app/installations/42/access_tokens')
    return Response.json(
      {
        token: 'offline',
        permissions: { metadata: 'read', organization_projects: 'read' },
      },
      { status: 201 },
    );
  assert.equal(
    new Headers(options.headers).get('authorization'),
    'Bearer offline',
  );
  if (url.pathname === '/installation/repositories')
    return Response.json({
      total_count: 3,
      repositories: [
        { owner, name, archived: false },
        { owner, name: 'snk-java-fiscal-xyz', archived: false },
        { owner, name: 'snk-java-acoffline', archived: true },
      ],
    });
  assert.equal(url.pathname, '/graphql');
  const { query, variables } = JSON.parse(options.body);
  assert.doesNotMatch(query, /mutation/i);
  assert.equal(variables.name, name);
  const project = {
    owner: { __typename: 'Organization', login },
    title: 'Fiscal',
    number: 8,
    closed: false,
  };
  return Response.json({
    data: {
      repository: {
        name,
        owner,
        isArchived: false,
        projectsV2: {
          nodes: [
            project,
            { ...project, title: 'Arquivado', number: 11, closed: true },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      },
    },
  });
};
