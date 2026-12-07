// Prova, por asserção, o comportamento do hook PostToolUse do Claude (GH-598, AC-03).
// Rodar: node --test scripts/test_hook_pos_edicao.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  avaliarEdicao,
  montarSaida,
  registrarTempo,
} from './hooks/pos-edicao.mjs';

const CAMINHO_NOVO = 'apps/web/src/components/NovoComponente.tsx';
// O último arquivo a sair da lista de legado, que só informava acima de 500 linhas (GH-598).
const CAMINHO_EX_LEGADO = 'apps/web/src/components/contracts/ContractViews.tsx';
const cwd = process.cwd();
const codigo = (n) => 'const x = 1;\n'.repeat(n);
const avaliar = (caminho, texto, env = {}) =>
  avaliarEdicao({ caminho, texto, cwd, env });

test('arquivo novo com 501 linhas de código bloqueia e cita a regra', async () => {
  const r = await avaliar(CAMINHO_NOVO, codigo(501));
  assert.equal(r.bloquear, true);
  assert.match(r.mensagem, /max-lines/);
  assert.match(r.mensagem, /NovoComponente\.tsx/);
});

test('ex-arquivo de legado acima do limite bloqueia como qualquer outro', async () => {
  const r = await avaliar(CAMINHO_EX_LEGADO, codigo(501));
  assert.equal(r.bloquear, true);
  assert.match(r.mensagem, /max-lines/);
});

test('nome genérico informa o aviso e não bloqueia', async () => {
  const r = await avaliar(CAMINHO_NOVO, 'const data = 1;\nexport { data };\n');
  assert.equal(r.bloquear, false);
  assert.match(r.mensagem, /id-denylist/);
});

test('arquivo limpo e formatado não diz nada', async () => {
  const r = await avaliar(CAMINHO_NOVO, 'export const limite = 1;\n');
  assert.equal(r.bloquear, false);
  assert.equal(r.mensagem, '');
});

test('fora de apps/**/*.ts(x) o hook ignora', async () => {
  for (const caminho of [
    'README.md',
    'apps/web/src/app.js',
    'scripts/x.ts',
    'apps/web/package.json',
  ]) {
    const r = await avaliar(caminho, codigo(900));
    assert.equal(r.bloquear, false, caminho);
    assert.equal(r.mensagem, '', caminho);
  }
});

test('APONTA_HOOKS=off desliga o hook', async () => {
  const r = await avaliar(CAMINHO_NOVO, codigo(501), { APONTA_HOOKS: 'off' });
  assert.equal(r.bloquear, false);
  assert.equal(r.mensagem, '');
});

test('formatação fora do Prettier informa, mas não bloqueia', async () => {
  const r = await avaliar(CAMINHO_NOVO, 'export const limite   =  1\n');
  assert.equal(r.bloquear, false);
  assert.match(r.mensagem, /prettier/i);
});

test('erro de lint junto com formatação errada ainda bloqueia', async () => {
  const r = await avaliar(CAMINHO_NOVO, codigo(501) + 'const y   =  2\n');
  assert.equal(r.bloquear, true);
});

test('muitos avisos: mostra só as 10 primeiras linhas e o total restante', async () => {
  // Cada função com o parâmetro `data` gera um aviso de id-denylist.
  const texto =
    Array.from(
      { length: 25 },
      (_, i) => `export const funcao${i} = (data) => data;`,
    ).join('\n') + '\n';
  const r = await avaliar(CAMINHO_NOVO, texto);
  const linhas = r.mensagem.split('\n');
  assert.ok(linhas.length <= 11, `veio ${linhas.length} linhas`);
  assert.match(linhas.at(-1), /mais \d+/);
});

test('montarSaida: bloqueio sai com código 2 e mensagem no stderr', () => {
  const s = montarSaida({ bloquear: true, mensagem: 'max-lines em X' });
  assert.equal(s.codigo, 2);
  assert.match(s.stderr, /max-lines em X/);
});

test('montarSaida: informação sai com código 0 e additionalContext', () => {
  const s = montarSaida({ bloquear: false, mensagem: 'id-denylist em X' });
  assert.equal(s.codigo, 0);
  const saida = JSON.parse(s.stdout);
  assert.equal(saida.hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(saida.hookSpecificOutput.additionalContext, /id-denylist/);
});

test('montarSaida: sem mensagem não escreve nada', () => {
  const s = montarSaida({ bloquear: false, mensagem: '' });
  assert.deepEqual(s, { codigo: 0, stdout: '', stderr: '' });
});

test('registrarTempo acrescenta uma linha JSON por chamada', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'hook-'));
  const log = join(pasta, 'hook-timing.jsonl');
  try {
    registrarTempo(log, { caminho: CAMINHO_NOVO, ms: 812, bloqueou: false });
    registrarTempo(log, { caminho: CAMINHO_NOVO, ms: 640, bloqueou: true });
    const linhas = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(linhas.length, 2);
    assert.equal(linhas[0].ms, 812);
    assert.equal(linhas[1].bloqueou, true);
    assert.ok(linhas[0].em, 'cada linha leva o instante da medição');
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
