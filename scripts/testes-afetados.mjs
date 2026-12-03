#!/usr/bin/env node
// Roda localmente só os testes que a mudança pode afetar (#654).
//
// Por que existe: a suíte inteira do web (jsdom, um processo por worker, cobertura v8) esgotou
// a memória de uma máquina de 16 GB várias vezes na série #598. A seleção usa o grafo de
// importação das próprias ferramentas (`vitest related`, `jest --findRelatedTests`), e na dúvida
// roda tudo. A suíte inteira continua no CI do PR e da fila de merge, que são a garantia final.
//
// Uso: node scripts/testes-afetados.mjs [--base <ref>] [--projeto web|api|todos]
//                                       [--cobertura] [--plano] [--workers <n>]
//   --plano      só mostra o que rodaria e por quê, sem rodar.
//   --cobertura  cobertura só dos arquivos de código alterados, sem os mínimos globais
//                (os mínimos valem para a suíte inteira e ficam com o CI).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(import.meta.url), '..', '..');

const PROJETOS = {
  web: {
    pasta: 'apps/web',
    // Arquivos que nenhum grafo de importação mostra, mas mudam o resultado de qualquer teste do
    // projeto: configuração, setup global, tipos do compilador. Mudou um deles, roda tudo.
    gatilhos: [
      /^apps\/web\/(package\.json|vite\.config\.[cm]?ts|tsconfig[^/]*\.json)$/,
      /^apps\/web\/src\/test-setup\.ts$/,
    ],
    codigo: /\.(tsx?|jsx?|mjs|cjs)$/,
    teste: /\.(test|spec)\.[cm]?[tj]sx?$/,
  },
  api: {
    pasta: 'apps/api',
    // O schema do Prisma gera o client que os specs importam; os mocks de `__mocks__` entram por
    // `moduleNameMapper`, fora do grafo que o `--findRelatedTests` enxerga.
    gatilhos: [
      /^apps\/api\/(package\.json|jest\.config\.c?[tj]s|tsconfig[^/]*\.json)$/,
      /^apps\/api\/prisma\/schema\.prisma$/,
      /^apps\/api\/src\/__mocks__\//,
    ],
    codigo: /\.(ts|js)$/,
    teste: /\.spec\.ts$/,
  },
};

// Mudou um destes, roda tudo nos dois projetos: dependências, compilador, o preset comum e as
// configurações de teste da raiz (`jest.config.ts`, `vitest.workspace.ts`).
const GATILHOS_GLOBAIS = [
  /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|nx\.json|jest\.preset\.js|jest\.config\.ts|vitest\.workspace\.ts|tsconfig(\.base)?\.json)$/,
];

/**
 * Decide o que rodar em cada projeto. Função pura: recebe os caminhos alterados (relativos à
 * raiz, com `/`), os apagados e os testes que leem arquivo pelo caminho; devolve um plano.
 */
export function planejarTestes({
  alterados,
  apagados = [],
  testesComLeitura = {},
  projetos = ['web', 'api'],
}) {
  const plano = {};
  const globais = alterados.filter((f) =>
    GATILHOS_GLOBAIS.some((g) => g.test(f)),
  );
  for (const nome of projetos) {
    const cfg = PROJETOS[nome];
    const prefixo = `${cfg.pasta}/`;
    const doProjeto = alterados.filter((f) => f.startsWith(prefixo));
    const apagadosDoProjeto = apagados.filter((f) => f.startsWith(prefixo));
    const gatilhos = doProjeto.filter((f) =>
      cfg.gatilhos.some((g) => g.test(f)),
    );
    if (globais.length || gatilhos.length) {
      plano[nome] = {
        modo: 'tudo',
        motivo: `gatilho alterado: ${[...globais, ...gatilhos].join(', ')}`,
      };
      continue;
    }
    // Um arquivo apagado ou renomeado some do grafo: quem o importava não seria achado.
    if (apagadosDoProjeto.length) {
      plano[nome] = {
        modo: 'tudo',
        motivo: `arquivo apagado ou renomeado: ${apagadosDoProjeto.join(', ')}`,
      };
      continue;
    }
    const codigo = doProjeto.filter((f) => cfg.codigo.test(f));
    const naoCodigo = doProjeto.filter((f) => !cfg.codigo.test(f));
    // Testes que leem arquivo pelo caminho não aparecem no grafo de importação do que leem.
    // O que varre uma pasta (`readdirSync`) entra sempre que o projeto mudou. O que lê arquivo
    // fixo entra quando o nome de um arquivo alterado, de qualquer projeto, aparece no texto do
    // teste: um teste do web lê a tabela de casos da api (`ticket-html-text-cases.json`).
    const nomes = alterados.map((f) => f.slice(f.lastIndexOf('/') + 1));
    const leitores = (testesComLeitura[nome] ?? []).filter(
      (t) =>
        !doProjeto.includes(t.arquivo) &&
        ((t.varrePasta && doProjeto.length > 0) ||
          nomes.some((n) => t.texto.includes(n))),
    );
    if (!doProjeto.length && !leitores.length) {
      plano[nome] = { modo: 'nada', motivo: 'nenhum arquivo do projeto mudou' };
      continue;
    }
    plano[nome] = {
      modo: 'relacionados',
      motivo: `${codigo.length} arquivo(s) de código e ${naoCodigo.length} outro(s) alterado(s)`,
      // Todos vão para o grafo, não só o código: um `.svg` ou `.json` importado por um
      // componente também liga o arquivo aos testes que o usam.
      arquivos: doProjeto,
      sempre: leitores.map((t) => t.arquivo),
      cobertura: codigo.filter((f) => !cfg.teste.test(f)),
    };
  }
  return plano;
}

function git(...args) {
  return execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8' })
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function arquivosAlterados(base) {
  const desde = git('merge-base', base, 'HEAD')[0];
  // Commits da branch, mudanças no índice e na árvore, e arquivos novos ainda fora do git.
  const linhas = [
    ...git('diff', '--name-status', '--no-renames', desde),
    ...git('ls-files', '--others', '--exclude-standard').map((f) => `A\t${f}`),
  ];
  const alterados = new Set();
  // Artefato do compilador que o `tsc` deixa fora do .gitignore; não é fonte de nada.
  const ignorar = (f) => f.endsWith('.tsbuildinfo');
  const apagados = new Set();
  for (const l of linhas) {
    const [status, arquivo] = l.split('\t');
    if (ignorar(arquivo)) continue;
    if (status === 'D') apagados.add(arquivo);
    else alterados.add(arquivo);
  }
  return {
    alterados: [...alterados],
    apagados: [...apagados].filter((f) => !existsSync(join(RAIZ, f))),
  };
}

export function testesQueLeemArquivo(nome) {
  const cfg = PROJETOS[nome];
  const achados = [];
  const visitar = (pasta) => {
    for (const e of readdirSync(pasta, { withFileTypes: true })) {
      const caminho = join(pasta, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules') visitar(caminho);
      } else if (cfg.teste.test(e.name)) {
        const texto = readFileSync(caminho, 'utf8');
        if (!/\b(readFileSync|readdirSync|readFile|readdir)\b/.test(texto))
          continue;
        achados.push({
          arquivo: relative(RAIZ, caminho).split(sep).join('/'),
          varrePasta: /\breaddir(Sync)?\b/.test(texto),
          texto,
        });
      }
    }
  };
  visitar(join(RAIZ, cfg.pasta, 'src'));
  return achados.sort((a, b) => a.arquivo.localeCompare(b.arquivo));
}

function rodar(comando, args, cwd, env = {}) {
  console.log(
    `\n$ (${relative(RAIZ, cwd) || '.'}) ${comando} ${args.join(' ')}`,
  );
  const r = spawnSync(comando, args, {
    cwd,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  });
  return r.status ?? 1;
}

/**
 * Monta o comando de um projeto a partir do passo do plano. Função pura (o ambiente entra como
 * parâmetro) para os testes conferirem os argumentos sem rodar nada.
 */
export function montarComando(
  nome,
  passo,
  { cobertura = false, workers, ambiente = process.env } = {},
) {
  const pasta = join(RAIZ, PROJETOS[nome].pasta);
  const doProjeto = (f) => relative(pasta, join(RAIZ, f)).split(sep).join('/');
  const env = {};
  let aviso;
  // Com só testes alterados não há código para medir: uma lista vazia viraria `include: []` no
  // Vitest e a cobertura padrão (com os mínimos globais) no Jest. Achado do QA no PR #656.
  const medirCobertura =
    cobertura && (passo.modo === 'tudo' || passo.cobertura.length > 0);
  if (cobertura && !medirCobertura)
    aviso = `[${nome}] sem cobertura: nenhum arquivo de código alterado, só testes`;
  if (nome === 'web') {
    const args =
      passo.modo === 'tudo'
        ? ['vitest', 'run']
        : [
            'vitest',
            'related',
            '--run',
            ...[...passo.arquivos, ...passo.sempre].map(doProjeto),
          ];
    // Sem `--workers`, vale o `maxWorkers` do `vite.config.mts` (2 fora do CI, ou a env).
    if (workers) args.push(`--maxWorkers=${workers}`);
    if (medirCobertura) {
      args.push('--coverage');
      if (passo.modo !== 'tudo')
        env.APONTA_COBERTURA_ARQUIVOS = JSON.stringify(
          passo.cobertura.map(doProjeto),
        );
    }
    return { comando: 'npx', args, pasta, env, aviso };
  }
  // O `jest.config.cts` não limita workers; o limite local fica aqui, igual ao do web.
  const args = [
    'jest',
    '-c',
    'jest.config.cts',
    `--maxWorkers=${workers ?? ambiente.APONTA_TEST_WORKERS ?? 2}`,
  ];
  if (passo.modo !== 'tudo')
    // O Jest sai com 1 quando `--findRelatedTests` não acha teste (mudança em `main.ts` ou num
    // arquivo sem spec); o Vitest sai com 0. Sem isto, a seleção reprovaria sem teste falhando.
    args.push(
      '--passWithNoTests',
      '--findRelatedTests',
      ...[...passo.arquivos, ...passo.sempre].map(doProjeto),
    );
  if (medirCobertura) {
    args.push('--coverage');
    if (passo.modo !== 'tudo') {
      args.push(
        '--coverageThreshold={}',
        ...passo.cobertura.map((f) => `--collectCoverageFrom=${doProjeto(f)}`),
      );
    }
  }
  return { comando: 'npx', args, pasta, env, aviso };
}

function executar(nome, passo, opcoes) {
  const { comando, args, pasta, env, aviso } = montarComando(
    nome,
    passo,
    opcoes,
  );
  if (aviso) console.log(aviso);
  return rodar(comando, args, pasta, env);
}

function main(argv) {
  const opcao = (nome, padrao) => {
    const i = argv.indexOf(nome);
    return i >= 0 ? argv[i + 1] : padrao;
  };
  const base = opcao('--base', 'origin/main');
  const projeto = opcao('--projeto', 'todos');
  const workers = opcao('--workers', undefined);
  const projetos = projeto === 'todos' ? ['web', 'api'] : [projeto];
  if (!projetos.every((p) => PROJETOS[p])) {
    console.error(`--projeto inválido: ${projeto} (use web, api ou todos)`);
    return 2;
  }
  const { alterados, apagados } = arquivosAlterados(base);
  const testesComLeitura = Object.fromEntries(
    projetos.map((p) => [p, testesQueLeemArquivo(p)]),
  );
  const plano = planejarTestes({
    alterados,
    apagados,
    testesComLeitura,
    projetos,
  });
  for (const [nome, passo] of Object.entries(plano)) {
    const extra =
      passo.modo === 'relacionados'
        ? ` (+${passo.sempre.length} que leem arquivo alterado ou varrem a pasta)`
        : '';
    console.log(`[${nome}] ${passo.modo}: ${passo.motivo}${extra}`);
  }
  if (argv.includes('--plano')) return 0;
  let falhou = 0;
  for (const [nome, passo] of Object.entries(plano)) {
    if (passo.modo === 'nada') continue;
    // Um projeto por vez: rodar os dois juntos dobraria o pico de memória.
    if (
      executar(nome, passo, {
        cobertura: argv.includes('--cobertura'),
        workers,
      }) !== 0
    )
      falhou = 1;
  }
  return falhou;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exit(main(process.argv.slice(2)));
}
