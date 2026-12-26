// Exclusivo dos ensaios offline de issues e criação de repositórios. Nunca carregado pelo produto.
const assert = require('node:assert/strict');
require('./destinations-offline.cjs');
const destinationFetch = globalThis.fetch;
const technical = 'snk-java-fiscal-acoffline';
const repository = 'dmrepositorio/' + technical;
const issues = '/repos/' + repository + '/issues';
const generated = 'teste-acoffline-financeiro-acoffline';
const generatedPath = '/repos/dmrepositorio/' + generated;
let generatedCount = 0;
let standaloneCount = 0;
let technicalCount = 0;
let firstRead = true;
let lostResponses = 0;

globalThis.fetch = async (input, options) => {
  const url = new URL(input.url ?? input);
  if (url.hostname !== 'api.github.com')
    return destinationFetch(input, options);
  const payload = options?.body ? JSON.parse(options.body) : {};
  if (
    url.pathname === '/app/installations/42/access_tokens' &&
    payload.permissions?.issues
  ) {
    const [name] = payload.repositories;
    assert.ok([technical, generated, 'aponta'].includes(name));
    assert.deepEqual(payload.repositories, [name]);
    assert.ok(['read', 'write'].includes(payload.permissions.issues));
    return Response.json(
      {
        token: 'offline-' + payload.permissions.issues,
        repositories: [{ full_name: 'dmrepositorio/' + name }],
        permissions: { issues: payload.permissions.issues },
      },
      { status: 201 },
    );
  }
  const auth = new Headers(options?.headers).get('Authorization');
  if (url.pathname === generatedPath + '/issues') {
    assert.equal(options.method, 'POST');
    assert.equal(auth, 'Bearer offline-write');
    assert.deepEqual(payload, {
      title: 'Primeira issue',
      body: 'Teste do modelo',
    });
    assert.equal(++generatedCount, 1);
    return Response.json({ number: 51 }, { status: 201 });
  }
  if (url.pathname === generatedPath + '/issues/51') {
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(auth, 'Bearer offline-read');
    assert.equal(generatedCount, 1);
    return Response.json({
      number: 51,
      repository_url: 'https://api.github.com' + generatedPath,
    });
  }
  if (url.pathname.startsWith(issues + '/')) {
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(auth, 'Bearer offline-read');
    const number = Number(url.pathname.slice(issues.length + 1));
    // O GitHub já publicou. A conferência do vínculo falha uma única vez.
    if (number === 47 && firstRead) {
      firstRead = false;
      return new Response(null, { status: 503 });
    }
    assert.ok(
      number === 45 ||
        number === 46 ||
        (number === 47 && technicalCount === 1) ||
        (number === 48 && lostResponses === 1),
    );
    return Response.json({
      number,
      repository_url: 'https://api.github.com/repos/' + repository,
      ...(number === 45 && { pull_request: {} }),
    });
  }
  if (
    url.pathname === issues ||
    url.pathname === '/repos/dmrepositorio/aponta/issues'
  ) {
    assert.equal(options.method, 'POST');
    assert.equal(auth, 'Bearer offline-write');
    if (url.pathname === issues) {
      if (payload.title === 'Resposta perdida') {
        lostResponses++;
        throw new Error('Simulação de perda de conexão');
      }
      assert.deepEqual(payload, {
        title: 'Entrega fiscal',
        body: 'Revisar documento',
      });
      return Response.json({ number: 46 + ++technicalCount }, { status: 201 });
    }
    assert.deepEqual(payload, {
      title: 'Título de teste',
      body: 'Texto de teste',
    });
    return Response.json(
      { number: 12344 + ++standaloneCount },
      { status: 201 },
    );
  }
  return destinationFetch(input, options);
};
