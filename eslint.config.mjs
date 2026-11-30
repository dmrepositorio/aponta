// Fonte única das regras de código do CLAUDE.md (SPEC #598). Hook do Claude e CI usam este arquivo.
// Só as regras do CLAUDE.md ficam ligadas: nada de conjunto "recommended", que traria centenas de
// avisos alheios à entrega e ampliaria diffs. Sem regras que precisam de tipos (type-aware): são
// lentas e o orçamento de tempo do gate é de 30 s (docs/delivery/controle-lint-refatoracao.md).
import tseslint from 'typescript-eslint';
import { arquivosLegados } from './eslint.legacy-grandes.mjs';

// Há diretivas eslint-disable herdadas que citam regras de plugins que este repositório não carrega.
// Sem a definição, o ESLint reprova a própria diretiva ("Definition for rule ... was not found").
// Plugin vazio só para a diretiva ser válida; troque por o plugin real quando ele existir.
const pluginReactHooksVazio = {
  rules: { 'exhaustive-deps': { meta: {}, create: () => ({}) } },
};

const PRODUCAO = ['apps/**/*.ts', 'apps/**/*.tsx'];
// Spec, teste e story não são código de produção; o baseline também os exclui (scripts/medir_qualidade.py).
const FORA_DO_ESCOPO = [
  '**/node_modules/**',
  '**/dist/**',
  '**/coverage/**',
  '**/out-tsc/**',
  '**/.nx/**',
  '**/__mocks__/**',
  '**/*.d.ts',
  '**/*.spec.ts',
  '**/*.spec.tsx',
  '**/*.test.ts',
  '**/*.test.tsx',
  '**/*.stories.ts',
  '**/*.stories.tsx',
];

// Contam só linhas de código: brancos e comentários ficam de fora, e os comentários de porquê
// são encorajados pelo CLAUDE.md, então não podem pesar contra o limite.
const LIMITE_ARQUIVO = [
  'max-lines',
  { max: 500, skipBlankLines: true, skipComments: true },
];
const NOMES_GENERICOS = ['data', 'handler', 'manager', 'utils', 'helper'];

export default [
  { ignores: FORA_DO_ESCOPO },
  {
    files: PRODUCAO,
    languageOptions: { parser: tseslint.parser },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'react-hooks': pluginReactHooksVazio,
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: {
      'max-lines': ['error', LIMITE_ARQUIVO[1]],
      // Aviso, não erro: `data` aparece em ~700 lugares (ex.: `const { data } = useQuery`). O número de
      // avisos é a catraca (controle-lint-refatoracao.md): pode cair, nunca subir.
      'id-denylist': ['warn', ...NOMES_GENERICOS],
      'max-lines-per-function': [
        'warn',
        { max: 150, skipBlankLines: true, skipComments: true },
      ],
      complexity: ['warn', 20],
    },
  },
  {
    // Legado: os arquivos acima de 500 linhas só avisam até serem refatorados. A lista só encolhe.
    files: arquivosLegados,
    rules: { 'max-lines': ['warn', LIMITE_ARQUIVO[1]] },
  },
];
