// Gate de formatação do CI (#606, AC-05 da SPEC #598): `prettier --check` só nos arquivos que o PR
// alterou. O repositório inteiro já foi formatado no #608 (fase 1b); conferir só os alterados evita
// que um PR seja reprovado por arquivo que ele não tocou.
// Rodar: BASE_SHA=<sha> node scripts/gate/prettier-alterados.mjs
//
// BASE_SHA vem do evento no ci.yml: base do PR, `base_sha` da fila de merge ou `before` do push.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EM_ESCOPO = /^apps\/.+\.tsx?$/;
// Mesmos de fora do eslint.config.mjs que não são código escrito à mão.
const FORA = /(^|\/)(node_modules|dist|coverage|out-tsc|\.nx)\/|\.d\.ts$/;

export function arquivosParaConferirFormato(caminhos) {
  return caminhos.filter((c) => EM_ESCOPO.test(c) && !FORA.test(c));
}

function alteradosDesde(base) {
  // ACMR: arquivo apagado não tem o que formatar. Três pontos: só o que o PR mudou desde a base.
  const saida = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=ACMR', `${base}...HEAD`],
    { cwd: RAIZ, encoding: 'utf8' },
  );
  return saida
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function principal() {
  const base = process.env.BASE_SHA;
  // Push sem commit anterior (branch nova) chega com `before` zerado: não há base para comparar.
  if (!base || /^0+$/.test(base)) {
    console.log('prettier-alterados: sem base para comparar, nada a conferir.');
    return;
  }
  const arquivos = arquivosParaConferirFormato(alteradosDesde(base)).filter(
    (c) => existsSync(join(RAIZ, c)),
  );
  if (arquivos.length === 0) {
    console.log('prettier-alterados: nenhum .ts/.tsx de apps/ alterado.');
    return;
  }
  const prettier = join(
    RAIZ,
    'node_modules',
    'prettier',
    'bin',
    'prettier.cjs',
  );
  try {
    execFileSync(process.execPath, [prettier, '--check', ...arquivos], {
      cwd: RAIZ,
      stdio: 'inherit',
    });
    console.log(`prettier-alterados: ok (${arquivos.length} arquivos).`);
  } catch {
    console.error(
      'prettier-alterados: rode "pnpm exec prettier --write <arquivo>" nos arquivos acima.',
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal();
}
