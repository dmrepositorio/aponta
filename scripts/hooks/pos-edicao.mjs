// Hook PostToolUse do Claude (GH-598, AC-03): confere o arquivo recém-editado contra as regras
// do CLAUDE.md. Fonte única das regras: eslint.config.mjs (o CI da fase 4 usa o mesmo arquivo).
//
// Por que só informa na maior parte: o legado (arquivos acima de 500 linhas, nomes genéricos)
// existe e só encolhe. Bloquear nele faria o agente "consertar" o que a entrega não toca e
// inflar o diff. Só `error` do ESLint bloqueia; aviso e Prettier informam.
//
// Desligar: APONTA_HOOKS=off no ambiente que lança o `claude`. O bloco `env` do settings.json
// não está confirmado como chegando ao hook; o ambiente do processo pai está.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOG_TEMPO = join(RAIZ, '.claude', 'hook-timing.jsonl');
const EM_ESCOPO = /^apps\/.+\.tsx?$/;

const normalizar = (caminho) => caminho.split(sep).join('/');

function caminhoRelativo(caminho, cwd) {
  const relativo = relative(cwd, caminho);
  return normalizar(relativo.startsWith('..') ? caminho : relativo);
}

async function achadosDoEslint(caminho, texto, cwd) {
  // Import tardio: o caminho "fora de escopo" não paga o custo de carregar o ESLint.
  const { ESLint } = await import('eslint');
  const eslint = new ESLint({ cwd });
  const [resultado] = await eslint.lintText(texto, {
    filePath: caminho,
    warnIgnored: false,
  });
  return resultado ? resultado.messages : [];
}

async function formatacaoConfere(caminho, texto, cwd) {
  const prettier = await import('prettier');
  const opcoes = await prettier.resolveConfig(join(cwd, caminho));
  // `auto` evita acusar CRLF do Windows; o repositório guarda LF (formatação em massa do #608).
  return prettier.check(texto, {
    ...opcoes,
    filepath: caminho,
    endOfLine: 'auto',
  });
}

function descrever(achado, caminho) {
  const nivel = achado.severity === 2 ? 'erro' : 'aviso';
  return `${caminho}:${achado.line} ${nivel} ${achado.ruleId}: ${achado.message}`;
}

export async function avaliarEdicao({ caminho, texto, cwd, env }) {
  if (env?.APONTA_HOOKS === 'off') return { bloquear: false, mensagem: '' };
  const relativo = caminhoRelativo(caminho, cwd);
  if (!EM_ESCOPO.test(relativo)) return { bloquear: false, mensagem: '' };

  // Em paralelo: o tempo do hook é o do mais lento, não a soma (orçamento p95 <= 3 s).
  const [achados, formatado] = await Promise.all([
    achadosDoEslint(relativo, texto, cwd),
    formatacaoConfere(relativo, texto, cwd),
  ]);

  const linhas = achados.map((a) => descrever(a, relativo));
  if (!formatado) {
    linhas.push(
      `${relativo} prettier: fora do formato; rode "pnpm exec prettier --write ${relativo}"`,
    );
  }
  const bloquear = achados.some((a) => a.severity === 2);
  return { bloquear, mensagem: limitar(linhas).join('\n') };
}

// Um arquivo legado grande tem centenas de avisos; despejá-los todos encheria o contexto do agente
// com ruído que a entrega não vai corrigir. Os erros vêm primeiro para nunca ficarem de fora.
const MAXIMO_LINHAS = 10;
function limitar(linhas) {
  if (linhas.length <= MAXIMO_LINHAS) return linhas;
  const ordenadas = [...linhas].sort(
    (a, b) => Number(b.includes(' erro ')) - Number(a.includes(' erro ')),
  );
  const resto = ordenadas.length - MAXIMO_LINHAS;
  return [
    ...ordenadas.slice(0, MAXIMO_LINHAS),
    `... e mais ${resto} achados (rode "pnpm exec eslint <arquivo>" para ver todos)`,
  ];
}

export function montarSaida({ bloquear, mensagem }) {
  if (!mensagem) return { codigo: 0, stdout: '', stderr: '' };
  if (bloquear) {
    // Código 2: o Claude vê o stderr e corrige. Qualquer outro código seria ignorado.
    return { codigo: 2, stdout: '', stderr: mensagem };
  }
  const saida = {
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: mensagem,
    },
  };
  return { codigo: 0, stdout: JSON.stringify(saida), stderr: '' };
}

export function registrarTempo(arquivoLog, medicao) {
  mkdirSync(dirname(arquivoLog), { recursive: true });
  const linha = { em: new Date().toISOString(), ...medicao };
  appendFileSync(arquivoLog, `${JSON.stringify(linha)}\n`);
}

async function lerEntrada() {
  const pedacos = [];
  for await (const pedaco of process.stdin) pedacos.push(pedaco);
  return JSON.parse(Buffer.concat(pedacos).toString('utf8') || '{}');
}

async function principal() {
  const inicio = performance.now();
  const entrada = await lerEntrada();
  const caminho = entrada.tool_input?.file_path;
  if (!caminho) return;
  const cwd = RAIZ;
  const resultado = await avaliarEdicao({
    caminho,
    // Lê do disco: o PostToolUse roda depois da edição, então o arquivo já está no estado final.
    texto: readFileSync(caminho, 'utf8'),
    cwd,
    env: process.env,
  });
  const saida = montarSaida(resultado);
  if (saida.stdout) process.stdout.write(saida.stdout);
  if (saida.stderr) process.stderr.write(saida.stderr);
  registrarTempo(LOG_TEMPO, {
    caminho: caminhoRelativo(caminho, cwd),
    ms: Math.round(performance.now() - inicio),
    bloqueou: resultado.bloquear,
  });
  process.exitCode = saida.codigo;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal().catch((erro) => {
    // Falha do próprio hook nunca atrapalha a edição: código 1 é erro não bloqueante.
    process.stderr.write(`hook pos-edicao: ${erro.message}\n`);
    process.exitCode = 1;
  });
}
