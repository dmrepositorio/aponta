// Prova, por asserção, que eslint.config.mjs aplica as regras de código do CLAUDE.md (GH-598).
// Rodar: node --test scripts/test_eslint_regras.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import blocosDeConfiguracao from '../eslint.config.mjs';

const eslint = new ESLint({ cwd: process.cwd() });
const CAMINHO_NOVO = 'apps/web/src/components/NovoComponente.tsx';
// O último arquivo a sair da lista de legado, que só avisava acima de 500 linhas (GH-598).
const CAMINHO_EX_LEGADO = 'apps/web/src/components/contracts/ContractViews.tsx';

async function lint(texto, filePath = CAMINHO_NOVO) {
  const [resultado] = await eslint.lintText(texto, {
    filePath,
    warnIgnored: false,
  });
  return resultado ? resultado.messages : [];
}

const regra = (mensagens, id) => mensagens.filter((m) => m.ruleId === id);
const codigo = (n) => 'const x = 1;\n'.repeat(n);

test('arquivo novo com 501 linhas de código reprova com max-lines (erro)', async () => {
  const achados = regra(await lint(codigo(501)), 'max-lines');
  assert.equal(achados.length, 1);
  assert.equal(achados[0].severity, 2);
});

test('500 linhas de código com brancos e comentários em volta passa', async () => {
  const texto = codigo(500) + '\n\n// comentário\n'.repeat(100);
  assert.equal(regra(await lint(texto), 'max-lines').length, 0);
});

test('ex-arquivo de legado acima do limite reprova como qualquer outro (erro)', async () => {
  const achados = regra(
    await lint(codigo(501), CAMINHO_EX_LEGADO),
    'max-lines',
  );
  assert.equal(achados.length, 1);
  assert.equal(achados[0].severity, 2);
});

test('a lista de legado acabou: um único bloco define max-lines, como erro em 500', () => {
  const limites = blocosDeConfiguracao
    .map((bloco) => bloco.rules?.['max-lines'])
    .filter(Boolean);
  assert.deepEqual(limites, [
    ['error', { max: 500, skipBlankLines: true, skipComments: true }],
  ]);
});

test('nomes genéricos declarados geram aviso', async () => {
  for (const nome of ['data', 'handler', 'manager', 'utils', 'helper']) {
    const achados = regra(
      await lint(`const ${nome} = 1;\nexport { ${nome} };\n`),
      'id-denylist',
    );
    assert.ok(achados.length >= 1, `deveria avisar sobre ${nome}`);
  }
});

test('nomes qualificados passam', async () => {
  const texto =
    'const ticketData = 1;\nconst closeTicketHandler = () => 1;\nconst metadata = 2;\nexport { ticketData, closeTicketHandler, metadata };\n';
  assert.equal(regra(await lint(texto), 'id-denylist').length, 0);
});

test('função muito longa gera aviso de max-lines-per-function', async () => {
  const corpo = '  const a = 1;\n'.repeat(400);
  const achados = regra(
    await lint(`export function enorme() {\n${corpo}}\n`),
    'max-lines-per-function',
  );
  assert.equal(achados.length, 1);
  assert.equal(achados[0].severity, 1);
});

test('função muito complexa gera aviso de complexity', async () => {
  const ramos = Array.from(
    { length: 60 },
    (_, i) => `  if (x === ${i}) { return ${i}; }\n`,
  ).join('');
  const achados = regra(
    await lint(
      `export function ramificada(x: number) {\n${ramos}  return -1;\n}\n`,
    ),
    'complexity',
  );
  assert.equal(achados.length, 1);
  assert.equal(achados[0].severity, 1);
});

test('arquivo de teste fica fora do escopo do lint', async () => {
  const achados = await lint(
    'const data = 1;\nexport { data };\n',
    'apps/web/src/Pagina.test.tsx',
  );
  assert.equal(achados.length, 0);
});

test('nome genérico é aviso (catraca), não erro', async () => {
  const [achado] = regra(
    await lint('const data = 1;\nexport { data };\n'),
    'id-denylist',
  );
  assert.equal(achado.severity, 1);
});

test('diretiva herdada de regra de plugin não carregado não vira erro', async () => {
  const texto =
    '// eslint-disable-next-line react-hooks/exhaustive-deps\nexport const a = 1;\n';
  const erros = (await lint(texto)).filter((m) => m.severity === 2);
  assert.equal(erros.length, 0);
});
