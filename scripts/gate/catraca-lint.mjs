// Gate de lint do CI com catraca (#606, AC-04 da SPEC #598).
// Rodar: node scripts/gate/catraca-lint.mjs            (confere; código 1 reprova)
//        node scripts/gate/catraca-lint.mjs --atualizar (baixa a catraca depois de limpar avisos)
//
// Por que uma catraca e não "zero avisos": o legado tem centenas de avisos (nomes genéricos,
// funções longas, os arquivos da lista de legado). Exigir zero travaria todo PR; ignorar deixaria
// crescer. O número por regra fica commitado em catraca-lint.json e só pode cair.
//
// Por que um ESLint só, e não `nx lint` por projeto: a configuração é a mesma (eslint.config.mjs,
// fonte única, AC-08) e uma passada sobre `apps/` custa uns 5 s, contra 17 a 22 s dos 4 projetos
// pelo Nx a frio (controle, fase 1). O orçamento do passo é de 30 s.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ARQUIVO_CATRACA = join(RAIZ, 'scripts', 'gate', 'catraca-lint.json');
const PRODUCAO = ['apps/**/*.ts', 'apps/**/*.tsx'];

export function contarAchadosDoEslint(resultados) {
  let erros = 0;
  const avisosPorRegra = {};
  for (const { messages } of resultados) {
    for (const achado of messages) {
      // Erro de sintaxe vem sem regra (`ruleId` nulo); ainda assim é erro e reprova.
      if (achado.severity === 2) erros += 1;
      else
        avisosPorRegra[achado.ruleId] =
          (avisosPorRegra[achado.ruleId] ?? 0) + 1;
    }
  }
  return { erros, avisosPorRegra: ordenarPorRegra(avisosPorRegra) };
}

function ordenarPorRegra(contagemPorRegra) {
  return Object.fromEntries(
    Object.entries(contagemPorRegra).sort(([a], [b]) => a.localeCompare(b)),
  );
}

function todasAsRegras(contagem, catraca) {
  return [
    ...new Set([
      ...Object.keys(catraca),
      ...Object.keys(contagem.avisosPorRegra),
    ]),
  ].sort();
}

export function compararComCatraca(contagem, catraca) {
  const linhas = [];
  if (contagem.erros > 0) {
    linhas.push(
      `${contagem.erros} erro(s) do ESLint: erro nunca entra (rode "pnpm exec eslint <arquivo>").`,
    );
  }
  const subiram = [];
  const cairam = [];
  for (const regra of todasAsRegras(contagem, catraca)) {
    const agora = contagem.avisosPorRegra[regra] ?? 0;
    const limite = catraca[regra] ?? 0;
    if (agora > limite)
      subiram.push(`${regra}: ${agora} avisos, catraca ${limite}`);
    if (agora < limite)
      cairam.push(`${regra}: ${agora} avisos, catraca ${limite}`);
  }
  if (subiram.length > 0) {
    linhas.push(
      'Avisos acima da catraca (o PR criou avisos novos; corrija-os, a catraca só cai):',
      ...subiram.map((l) => `  ${l}`),
    );
  }
  // Queda só lembra, não reprova. O AC-04 manda falhar só por erro ou aumento. Reprovar na queda
  // travaria a fila de merge quando dois PRs baixam a catraca para o mesmo número: o JSON não
  // conflita e o grupo fica abaixo dele sem que nenhum PR tenha errado (achado do QA no #622).
  // O custo aceito: a folga não baixada pode ser gasta por outro PR até alguém rodar --atualizar.
  const lembretes =
    cairam.length > 0
      ? [
          'Avisos abaixo da catraca: baixe-a com "node scripts/gate/catraca-lint.mjs --atualizar" e commite o JSON.',
          ...cairam.map((l) => `  ${l}`),
        ]
      : [];
  return { aprovado: linhas.length === 0, linhas, lembretes };
}

export function catracaAtualizada(contagem, catraca) {
  const nova = {};
  const recusadas = [];
  for (const regra of todasAsRegras(contagem, catraca)) {
    const agora = contagem.avisosPorRegra[regra] ?? 0;
    const limite = catraca[regra] ?? 0;
    if (agora > limite) recusadas.push(regra);
    const valor = Math.min(agora, limite);
    if (valor > 0) nova[regra] = valor;
  }
  return { catraca: nova, recusadas };
}

async function contarNoRepositorio() {
  const { ESLint } = await import('eslint');
  const eslint = new ESLint({ cwd: RAIZ });
  return contarAchadosDoEslint(await eslint.lintFiles(PRODUCAO));
}

async function principal(argumentos) {
  const inicio = performance.now();
  const contagem = await contarNoRepositorio();
  const catraca = JSON.parse(
    readFileSync(ARQUIVO_CATRACA, 'utf8'),
  ).avisosPorRegra;
  const segundos = ((performance.now() - inicio) / 1000).toFixed(1);

  if (argumentos.includes('--atualizar')) {
    const { catraca: nova, recusadas } = catracaAtualizada(contagem, catraca);
    writeFileSync(
      ARQUIVO_CATRACA,
      `${JSON.stringify({ avisosPorRegra: nova }, null, 2)}\n`,
    );
    console.log(`catraca-lint: gravada ${JSON.stringify(nova)}`);
    if (recusadas.length > 0) {
      console.error(
        `catraca-lint: não subi ${recusadas.join(', ')}; corrija os avisos novos.`,
      );
      process.exitCode = 1;
    }
    return;
  }

  const { aprovado, linhas, lembretes } = compararComCatraca(contagem, catraca);
  const resumo = `${contagem.erros} erros, avisos ${JSON.stringify(contagem.avisosPorRegra)}, ${segundos} s`;
  if (lembretes.length > 0) console.log(lembretes.join('\n'));
  if (aprovado) {
    console.log(`catraca-lint: ok (${resumo})`);
    return;
  }
  console.error(`catraca-lint: reprovado (${resumo})\n${linhas.join('\n')}`);
  process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal(process.argv.slice(2)).catch((erro) => {
    console.error(`catraca-lint: ${erro.stack ?? erro.message}`);
    process.exitCode = 1;
  });
}
