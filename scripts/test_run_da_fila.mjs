// Prova, por asserção, quando o CI do push na main pode pular a suíte (#655).
// Rodar: node --test scripts/test_run_da_fila.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { procurarRunDaFila } from './gate/run-da-fila.mjs';

const SHA = 'a'.repeat(40);
const AMBIENTE = {
  GITHUB_API_URL: 'https://api.exemplo',
  GITHUB_REPOSITORY: 'dono/repo',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_SHA: SHA,
  GITHUB_RUN_ATTEMPT: '1',
  CHAVE_DO_CACHE: 'node-cache-Linux-x64-pnpm-abc',
};
const runDaFila = (mudanca = {}) => ({
  id: 77,
  event: 'merge_group',
  status: 'completed',
  conclusion: 'success',
  head_sha: SHA,
  head_branch: 'gh-readonly-queue/main/pr-1-abc',
  ...mudanca,
});
const cacheDaMain = { ref: 'refs/heads/main', key: AMBIENTE.CHAVE_DO_CACHE };
const procurar = ({
  runs = [runDaFila()],
  caches = [cacheDaMain],
  ambiente = {},
} = {}) =>
  procurarRunDaFila({ ...AMBIENTE, ...ambiente }, async (caminho) =>
    caminho.includes('/caches?')
      ? { actions_caches: caches }
      : { workflow_runs: runs },
  );

test('commit aprovado pela fila: devolve o run usado', async () => {
  assert.equal((await procurar()).run, 77);
});

test('merge direto ou push manual (sem run da fila): roda tudo', async () => {
  assert.equal((await procurar({ runs: [] })).run, null);
});

for (const [caso, mudanca] of [
  ['de outro commit', { head_sha: 'b'.repeat(40) }],
  ['reprovado', { conclusion: 'failure' }],
  ['ainda em andamento', { status: 'in_progress', conclusion: null }],
  ['de pull_request', { event: 'pull_request' }],
  ['da fila de outra branch', { head_branch: 'gh-readonly-queue/dev/pr-1-a' }],
]) {
  test(`run ${caso} não serve: roda tudo`, async () => {
    assert.equal((await procurar({ runs: [runDaFila(mudanca)] })).run, null);
  });
}

for (const [caso, ambiente] of [
  ['pull_request', { GITHUB_EVENT_NAME: 'pull_request' }],
  ['merge_group', { GITHUB_EVENT_NAME: 'merge_group' }],
  ['push em outra branch', { GITHUB_REF: 'refs/heads/dev' }],
  ['reexecução manual do run', { GITHUB_RUN_ATTEMPT: '2' }],
]) {
  test(`${caso}: roda tudo`, async () => {
    assert.equal((await procurar({ ambiente })).run, null);
  });
}

test('sem o cache do pnpm na main para este lockfile: roda tudo, para gravá-lo', async () => {
  const doPr = { ...cacheDaMain, ref: 'refs/pull/1/merge' };
  const antigo = { ...cacheDaMain, key: 'node-cache-Linux-x64-pnpm-velho' };
  for (const caches of [[], [doPr], [antigo]]) {
    assert.equal((await procurar({ caches })).run, null);
  }
});

test('API fora do ar: roda tudo, sem derrubar o passo', async () => {
  const resultado = await procurarRunDaFila(AMBIENTE, async () => {
    throw new Error('HTTP 503');
  });
  assert.equal(resultado.run, null);
  assert.match(resultado.motivo, /503/);
});

test('ci.yml: só o push pode pular, e os 4 jobs da suíte usam a mesma condição', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8').replace(
    /\r/g,
    '',
  );
  const jobs = Object.fromEntries(
    ci
      .split('\njobs:\n')[1]
      .split(/\n(?= {2}[\w-]+:\n)/)
      // O primeiro pedaço é o comentário antes do primeiro job.
      .slice(1)
      .map((bloco) => [bloco.match(/^ {2}([\w-]+):$/m)[1], bloco]),
  );
  const { 'run-da-fila': decisao, ...suite } = jobs;
  assert.deepEqual(Object.keys(suite), [
    'checagens',
    'testes-web',
    'typecheck-unit-build',
    'e2e',
  ]);
  // Job pulado conta como aprovado no check exigido: fora do push, a condição não pode depender da saída.
  const condicao =
    "    if: ${{ !cancelled() && (github.event_name != 'push' || needs.run-da-fila.outputs.run == '') }}\n";
  for (const [nome, bloco] of Object.entries(suite)) {
    assert.ok(bloco.includes(condicao), nome);
    assert.match(bloco, /^ {4}needs: .*run-da-fila/m, nome);
  }
  assert.match(decisao, /^ {4}if: github\.event_name == 'push'$/m);
  // Falha da decisão não pode reprovar o run: os outros jobs rodam tudo.
  assert.match(decisao, /^ {4}continue-on-error: true$/m);
});
