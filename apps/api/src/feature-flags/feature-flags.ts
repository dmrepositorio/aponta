/**
 * Feature flags controlam quem vê uma funcionalidade; não são etapa do pipeline.
 * Cada flag tem responsável, valor padrão e data de remoção. O teste desta pasta
 * falha quando uma flag registrada passa da data: flag morta sai do código.
 * Valor por ambiente: variável FEATURE_<CHAVE_EM_MAIUSCULAS> = true | false.
 */
export interface FeatureFlag {
  /** kebab-case, estável; vira FEATURE_<KEY> no ambiente. */
  key: string;
  description: string;
  /** Quem decide ligar, desligar e remover. */
  owner: string;
  defaultValue: boolean;
  /** AAAA-MM-DD: até quando a flag pode existir. */
  removeBy: string;
}

export const FEATURE_FLAGS: readonly FeatureFlag[] = [
  {
    key: 'public-reply-email',
    description:
      'Enviar resposta pública da equipe ao solicitante em HTML e texto',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'technical-estimates',
    description:
      'Estimativa técnica, prazo e controle de apontamentos do chamado',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'ticket-commercial-organization-on-create',
    description: 'Escolher a empresa comercial na abertura de chamados',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'github-criar-repositorios',
    description: 'Criar repositórios privados por modelo nas entregas técnicas',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'github-destinos',
    description:
      'Consultar e selecionar destinos técnicos da instalação GitHub',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'github-issues-por-entrega',
    description:
      'Autorizar issues no repositório privado vinculado à entrega do chamado',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'github-criar-issue',
    description: 'Publicar uma issue revisada pelo técnico a partir do chamado',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
  {
    key: 'github-chamado',
    description: 'Vincular issues e pull requests do GitHub ao chamado',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-03-31',
  },
  {
    key: 'aceite-atendimento',
    description:
      'Aceite opcional do atendimento presencial ou pelo portal do solicitante',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-03-31',
  },
  {
    key: 'fechamento-automatico-cronometro',
    description:
      'Fechamento automático do cronômetro (limite da agenda, pausa de 2 dias, janela fechada) e o e-mail de aviso',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-03-31',
  },
  {
    key: 'liberacoes-apontamento',
    description:
      'Liberações de apontamento: lançamento fora da regra e cronômetro encerrado viram pendentes de aprovação',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-03-31',
  },
  {
    key: 'sino-notificacoes',
    description:
      'Sino de notificação: avisos dentro do sistema para o fechamento automático e as liberações',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-03-31',
  },
  {
    key: 'convite-e-redefinicao-usuario',
    description:
      'Convite e redefinição de senha de usuário por e-mail (enviar convite, redefinir, esqueci minha senha e definir senha)',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-01-15',
  },
  {
    key: 'autenticacao-dois-fatores',
    description:
      'Ativar o segundo fator (TOTP) em Minha Conta; quem já ativou segue sendo desafiado no login mesmo com a flag desligada',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-01-31',
  },
  {
    key: 'login-social-google',
    description:
      'Entrar com a conta Google (só em conta que já existe no Aponta); o botão também depende das variáveis OAUTH_GOOGLE_* do ambiente',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-01-31',
  },
  {
    key: 'login-social-github',
    description:
      'Entrar com a conta GitHub (só em conta que já existe no Aponta); o botão também depende das variáveis OAUTH_GITHUB_* do ambiente',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-01-31',
  },
  {
    key: 'consulta-cnpj-alternativa',
    description:
      'Consulta de CNPJ em ReceitaWS e minhareceita.org quando a BrasilAPI não acha o CNPJ ou falha',
    owner: 'alfredo',
    defaultValue: true,
    removeBy: '2027-01-31',
  },
  {
    key: 'rbac-permission-only',
    description:
      'Tudo por regras (#523): autorização só por permissão do grupo, sem checagem por perfil; sem uso enquanto as fases seguintes não o lerem',
    owner: 'alfredo',
    defaultValue: false,
    removeBy: '2027-03-31',
  },
];

/** Chave tipada da flag "tudo por regras" (#523); env FEATURE_RBAC_PERMISSION_ONLY. */
export const RBAC_PERMISSION_ONLY_FLAG = 'rbac-permission-only';

export const FEATURE_FLAGS_TOKEN = 'FEATURE_FLAGS';
export const FEATURE_ENV_TOKEN = 'FEATURE_ENV';

const envName = (key: string) =>
  'FEATURE_' + key.toUpperCase().replace(/-/g, '_');

export function resolveFlags(
  flags: readonly FeatureFlag[],
  env: Record<string, string | undefined>,
): Record<string, boolean> {
  const resolved: Record<string, boolean> = {};
  for (const flag of flags) {
    const value = env[envName(flag.key)];
    resolved[flag.key] =
      value === 'true' ? true : value === 'false' ? false : flag.defaultValue;
  }
  return resolved;
}

export function flagProblems(
  flags: readonly FeatureFlag[],
  today: Date,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const day = today.toISOString().slice(0, 10);
  for (const flag of flags) {
    if (seen.has(flag.key)) {
      problems.push(`${flag.key}: chave duplicada`);
      continue;
    }
    seen.add(flag.key);
    if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(flag.key)) {
      problems.push(`${flag.key}: chave fora do padrão kebab-case`);
    } else if (!flag.owner || !flag.description) {
      problems.push(`${flag.key}: sem responsável ou descrição`);
    } else if (
      !/^\d{4}-\d{2}-\d{2}$/.test(flag.removeBy) ||
      Number.isNaN(Date.parse(flag.removeBy))
    ) {
      problems.push(`${flag.key}: data de remoção inválida (${flag.removeBy})`);
    } else if (flag.removeBy < day) {
      problems.push(
        `${flag.key}: passou da data de remoção (${flag.removeBy})`,
      );
    }
  }
  return problems;
}
