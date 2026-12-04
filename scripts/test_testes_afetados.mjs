// Testes da decisão do `scripts/testes-afetados.mjs` (#654): na dúvida, roda tudo.
// Rodar: node --test scripts/test_testes_afetados.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  montarComando,
  planejarTestes,
  testesQueLeemArquivo,
} from './testes-afetados.mjs';

// Três formas reais de leitura: arquivo fixo do próprio projeto, arquivo fixo de outro projeto
// e varredura de pasta.
const leitura = {
  web: [
    {
      arquivo: 'apps/web/src/styles.focus.test.ts',
      varrePasta: false,
      texto: "readFileSync(resolve(__dirname, 'styles.css'), 'utf8')",
    },
    {
      arquivo:
        'apps/web/src/components/tickets/richTextToPlainText.shared-cases.test.ts',
      varrePasta: false,
      texto:
        "'../../../../api/src/tickets/__fixtures__/ticket-html-text-cases.json'",
    },
    {
      arquivo: 'apps/web/src/components/ds/focusToken.guard.test.ts',
      varrePasta: true,
      texto: 'readdirSync(dir, { withFileTypes: true })',
    },
  ],
  api: [
    {
      arquivo:
        'apps/api/src/permission-groups/default-audit-keys.rbac-1f.spec.ts',
      varrePasta: true,
      texto: "readdirSync(migrationsDir) ... 'migration.sql'",
    },
  ],
};

test('sem mudança num projeto, ele não roda', () => {
  const plano = planejarTestes({
    alterados: ['docs/x.md'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'nada');
  assert.equal(plano.api.modo, 'nada');
});

test('arquivo de código seleciona os relacionados e os que varrem a pasta, não os que leem outro arquivo', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/pages/UsersPage.tsx'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'relacionados');
  assert.deepEqual(plano.web.arquivos, ['apps/web/src/pages/UsersPage.tsx']);
  assert.deepEqual(plano.web.sempre, [
    'apps/web/src/components/ds/focusToken.guard.test.ts',
  ]);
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

test('CSS alterado roda os testes que leem o CSS, e o CSS também vai para o grafo', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/styles.css'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'relacionados');
  assert.deepEqual(plano.web.arquivos, ['apps/web/src/styles.css']);
  assert.ok(plano.web.sempre.includes('apps/web/src/styles.focus.test.ts'));
  assert.deepEqual(plano.web.cobertura, []);
});

test('tabela de casos da api alterada roda o teste do web que a lê', () => {
  const plano = planejarTestes({
    alterados: [
      'apps/api/src/tickets/__fixtures__/ticket-html-text-cases.json',
    ],
    testesComLeitura: leitura,
  });
  assert.equal(plano.web.modo, 'relacionados');
  assert.deepEqual(plano.web.arquivos, []);
  assert.deepEqual(plano.web.sempre, [
    'apps/web/src/components/tickets/richTextToPlainText.shared-cases.test.ts',
  ]);
  assert.equal(plano.api.modo, 'relacionados');
  assert.deepEqual(plano.api.sempre, [
    'apps/api/src/permission-groups/default-audit-keys.rbac-1f.spec.ts',
  ]);
});

test('migration nova roda os testes da api que varrem as migrations', () => {
  const plano = planejarTestes({
    alterados: ['apps/api/prisma/migrations/20261202000000_x/migration.sql'],
    testesComLeitura: leitura,
  });
  assert.equal(plano.api.modo, 'relacionados');
  assert.deepEqual(plano.api.sempre, [
    'apps/api/src/permission-groups/default-audit-keys.rbac-1f.spec.ts',
  ]);
  assert.equal(plano.web.modo, 'nada');
});

test('teste que lê arquivo e também mudou não aparece duas vezes', () => {
  const plano = planejarTestes({
    alterados: ['apps/web/src/styles.focus.test.ts', 'apps/web/src/styles.css'],
    testesComLeitura: leitura,
  });
  assert.ok(plano.web.arquivos.includes('apps/web/src/styles.focus.test.ts'));
  assert.ok(!plano.web.sempre.includes('apps/web/src/styles.focus.test.ts'));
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
  'jest.config.ts',
  'vitest.workspace.ts',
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

// Contra os arquivos reais: se a busca parar de reconhecer leitura de arquivo, a seleção deixaria
// esses testes de fora sem aviso (aconteceu no desenvolvimento do #654, com o `\b` da regex).
test('a busca acha nos testes reais quem lê arquivo fixo e quem varre pasta', () => {
  const web = Object.fromEntries(
    testesQueLeemArquivo('web').map((t) => [t.arquivo, t.varrePasta]),
  );
  assert.equal(web['apps/web/src/styles.focus.test.ts'], false);
  assert.equal(
    web['apps/web/src/components/ds/focusToken.guard.test.ts'],
    true,
  );
  assert.equal(
    web[
      'apps/web/src/components/tickets/richTextToPlainText.shared-cases.test.ts'
    ],
    false,
  );
  assert.equal(web['apps/web/src/pages/UsersPage.test.tsx'], undefined);
  const api = Object.fromEntries(
    testesQueLeemArquivo('api').map((t) => [t.arquivo, t.varrePasta]),
  );
  assert.equal(
    api['apps/api/src/permission-groups/default-audit-keys.rbac-1f.spec.ts'],
    true,
  );
  assert.equal(api['apps/api/src/tickets/html-to-search-text.spec.ts'], false);
});

// Montagem do comando (achados do QA no PR #656).
const relacionadosApi = {
  modo: 'relacionados',
  arquivos: ['apps/api/src/main.ts'],
  sempre: [],
  cobertura: ['apps/api/src/main.ts'],
};

test('na api, seleção sem nenhum teste relacionado não reprova', () => {
  // O Jest sai com 1 quando `--findRelatedTests` não acha teste (o Vitest sai com 0).
  const { args } = montarComando('api', relacionadosApi, { ambiente: {} });
  assert.ok(args.includes('--passWithNoTests'));
  assert.ok(args.includes('--findRelatedTests'));
});

test('na api, o modo tudo não aceita suíte vazia', () => {
  const { args } = montarComando('api', { modo: 'tudo' }, { ambiente: {} });
  assert.ok(!args.includes('--passWithNoTests'));
});

test('a api usa 2 workers, APONTA_TEST_WORKERS muda e --workers manda', () => {
  const workers = (opcoes) =>
    montarComando('api', { modo: 'tudo' }, opcoes).args.find((a) =>
      a.startsWith('--maxWorkers='),
    );
  assert.equal(workers({ ambiente: {} }), '--maxWorkers=2');
  assert.equal(
    workers({ ambiente: { APONTA_TEST_WORKERS: '1' } }),
    '--maxWorkers=1',
  );
  assert.equal(
    workers({ workers: '3', ambiente: { APONTA_TEST_WORKERS: '1' } }),
    '--maxWorkers=3',
  );
});

test('com --cobertura e nenhum arquivo de código alterado, não mede cobertura', () => {
  // Lista vazia viraria `include: []` no Vitest e `collectCoverageFrom` padrão no Jest.
  const soTeste = {
    modo: 'relacionados',
    arquivos: ['apps/web/src/pages/UsersPage.test.tsx'],
    sempre: [],
    cobertura: [],
  };
  const web = montarComando('web', soTeste, { cobertura: true, ambiente: {} });
  assert.ok(!web.args.includes('--coverage'));
  assert.equal(web.env.APONTA_COBERTURA_ARQUIVOS, undefined);
  assert.match(web.aviso, /cobertura/);
  const api = montarComando(
    'api',
    { ...soTeste, arquivos: ['apps/api/src/x.spec.ts'] },
    { cobertura: true, ambiente: {} },
  );
  assert.ok(!api.args.includes('--coverage'));
});

test('com --cobertura e código alterado, mede só esses arquivos', () => {
  const web = montarComando(
    'web',
    {
      modo: 'relacionados',
      arquivos: ['apps/web/src/pages/UsersPage.tsx'],
      sempre: [],
      cobertura: ['apps/web/src/pages/UsersPage.tsx'],
    },
    { cobertura: true, ambiente: {} },
  );
  assert.ok(web.args.includes('--coverage'));
  assert.deepEqual(JSON.parse(web.env.APONTA_COBERTURA_ARQUIVOS), [
    'src/pages/UsersPage.tsx',
  ]);
  const api = montarComando('api', relacionadosApi, {
    cobertura: true,
    ambiente: {},
  });
  assert.ok(api.args.includes('--collectCoverageFrom=src/main.ts'));
  assert.ok(api.args.includes('--coverageThreshold={}'));
});
