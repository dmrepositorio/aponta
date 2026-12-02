// Testes da decisão do `scripts/testes-afetados.mjs` (#654): na dúvida, roda tudo.
// Rodar: node --test scripts/test_testes_afetados.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planejarTestes } from './testes-afetados.mjs';

const leitura = {
  web: ['apps/web/src/styles.focus.test.ts'],
  api: ['apps/api/src/tickets/html-to-search-text.spec.ts'],
};

test('sem mudança num projeto, ele não roda', () => {
  const plano = planejarTestes({
    alterados: ['docs/x.md'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'nada');
  assert.equal(plano.api.modo, 'nada');
});

test('arquivo de código seleciona os relacionados, mais os que leem arquivo pelo caminho', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/pages/UsersPage.tsx'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'relacionados');
  assert.deepEqual(plano.web.arquivos, ['apps/web/src/pages/UsersPage.tsx']);
  assert.deepEqual(plano.web.sempre, ['apps/web/src/styles.focus.test.ts']);
  assert.deepEqual(plano.web.cobertura, ['apps/web/src/pages/UsersPage.tsx']);
  assert.equal(plano.api.modo, 'nada');
});

test('teste alterado entra na seleção, mas não na cobertura', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/pages/UsersPage.test.tsx'],
    testesComLeitura: leitura,
  });
  assert.deepEqual(plano.web.arquivos, [
    'apps/web/src/pages/UsersPage.test.tsx',
  ]);
  assert.deepEqual(plano.web.cobertura, []);
});

test('CSS ou outro arquivo fora do grafo ainda roda os testes que leem arquivo', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/styles.css'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'relacionados');
  assert.deepEqual(plano.web.arquivos, []);
  assert.deepEqual(plano.web.sempre, ['apps/web/src/styles.focus.test.ts']);
});

test('teste que lê arquivo e também mudou não aparece duas vezes', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/styles.focus.test.ts'],
    testesComLeitura: leitura,
  });
  assert.deepEqual(plano.web.arquivos, ['apps/web/src/styles.focus.test.ts']);
  assert.deepEqual(plano.web.sempre, []);
});

for (const gatilho of [
  'apps/web/vite.config.mts',
  'apps/web/src/test-setup.ts',
  'apps/web/tsconfig.spec.json',
  'apps/web/package.json',
]) {
  test(`gatilho do web (${gatilho}) roda o web inteiro e não mexe na api`, () => {
    const plano = planejarTestes({
      alterados: [gatilho],
      testesComLeitura: leitura,
    });
    assert.equal(plano.web.modo, 'tudo');
    assert.match(plano.web.motivo, /gatilho/);
    assert.equal(plano.api.modo, 'nada');
  });
}

for (const gatilho of [
  'apps/api/jest.config.cts',
  'apps/api/prisma/schema.prisma',
  'apps/api/src/__mocks__/@nestjs/event-emitter.js',
  'apps/api/tsconfig.spec.json',
]) {
  test(`gatilho da api (${gatilho}) roda a api inteira`, () => {
    const plano = planejarTestes({
      alterados: [gatilho],
      testesComLeitura: leitura,
    });
    assert.equal(plano.api.modo, 'tudo');
    assert.equal(plano.web.modo, 'nada');
  });
}

for (const gatilho of [
  'package.json',
  'pnpm-lock.yaml',
  'nx.json',
  'tsconfig.base.json',
  'jest.preset.js',
]) {
  test(`gatilho global (${gatilho}) roda tudo nos dois projetos`, () => {
    const plano = planejarTestes({
      alterados: [gatilho],
      testesComLeitura: leitura,
    });
    assert.equal(plano.web.modo, 'tudo');
    assert.equal(plano.api.modo, 'tudo');
  });
}

test('arquivo apagado ou renomeado roda o projeto inteiro', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/components/Novo.tsx'],
    apagados: ['apps/web/src/components/Antigo.tsx'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'tudo');
  assert.match(plano.web.motivo, /apagado/);
});

test('o filtro de projeto limita o plano', () => {
  const plano = planejarTestes({
    alterados: ['pnpm-lock.yaml'],
    testesComLeitura: leitura,
    projetos: ['api'],
  });
  assert.deepEqual(Object.keys(plano), ['api']);
});
