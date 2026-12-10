import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const RBAC_TRACKER_523_PERMISSIONS: PermissionDefinition[] = [
  // Fase 1a do tracker #523 (#532): chaves que vão substituir as decisões por
  // perfil (User.role) dentro dos services. Aditivas: nenhum código de decisão
  // as consulta ainda; os grupos padrão as recebem pela migração
  // 20261127120000_rbac_1a_default_group_permissions.
  {
    key: 'VIEW_TEAM_MEMBER_NAMES',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar o nome dos membros da equipe nos comentários',
  },
  {
    key: 'VIEW_REQUESTER_CONTACT_INFO',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar telefone e ramal do solicitante',
  },
  {
    key: 'POST_INTERNAL_NOTES',
    category: PermissionCategory.TECHNICAL,
    label: 'Publicar notas internas nos tickets',
  },
  {
    key: 'ASSIGN_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Atribuir tickets a um responsável',
  },
  {
    key: 'OPEN_TICKETS_ON_BEHALF',
    category: PermissionCategory.TECHNICAL,
    label: 'Abrir tickets em nome de outro solicitante',
  },
  {
    key: 'USE_INTERNAL_SERVICE_DESKS',
    category: PermissionCategory.TECHNICAL,
    label: 'Usar mesas de uso interno e mesas só para atendentes',
  },
  {
    key: 'LAUNCH_WORKLOG_ON_BEHALF',
    category: PermissionCategory.TECHNICAL,
    label: 'Lançar apontamento em nome de outro técnico',
  },
  {
    key: 'DELETE_ANY_WORKLOG',
    category: PermissionCategory.TECHNICAL,
    label: 'Excluir apontamento de outro usuário',
  },
  {
    key: 'AUTHORIZE_WORKLOG_BONUS',
    category: PermissionCategory.TECHNICAL,
    label: 'Autorizar bonificação em apontamentos',
  },
  {
    key: 'SET_WORKLOG_MANUAL_VALUE',
    category: PermissionCategory.TECHNICAL,
    label: 'Informar valor manual em apontamentos',
  },
  {
    key: 'DELETE_KNOWLEDGE_ARTICLES',
    category: PermissionCategory.TECHNICAL,
    label: 'Excluir artigos da base de conhecimento de outros autores',
  },
  {
    key: 'VIEW_ALL_KNOWLEDGE_ARTICLES',
    category: PermissionCategory.TECHNICAL,
    label:
      'Visualizar todos os artigos da base de conhecimento, inclusive privados',
  },
  {
    key: 'VIEW_CONTRACT_FINANCIALS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar valores financeiros dos contratos',
  },
  {
    key: 'VIEW_COMMERCIAL_RESULT',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar resultado e custos comerciais',
  },

  // Fase 1e do tracker #523 (#540): chaves de alcance de dados (SCOPE_KEYS do resolvedor
  // de escopo em core/security). VIEW_ALL_CLIENT_TICKETS já existe acima.
  // Nenhum caller as consulta ainda; os grupos padrão as recebem pela migração
  // 20261128120000_rbac_1e_default_group_scope_keys. Nenhuma é GROUP_ONLY.
  {
    key: 'VIEW_ALL_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todos os tickets',
  },
  {
    key: 'VIEW_DESK_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar os tickets das mesas em que atua',
  },
  {
    key: 'VIEW_OWN_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar apenas os próprios tickets',
  },
  {
    key: 'VIEW_ALL_SERVICE_DESKS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todas as mesas de serviço',
  },
  {
    key: 'VIEW_ORGANIZATION_SERVICE_DESKS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar as mesas de serviço disponíveis para a organização',
  },
  {
    key: 'VIEW_ASSIGNED_SERVICE_DESKS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar as mesas de serviço em que atua',
  },
  {
    key: 'VIEW_ALL_CREDENTIALS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todas as credenciais',
  },
  {
    key: 'VIEW_ALL_CONTRACTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todos os contratos',
  },
  {
    key: 'VIEW_ORGANIZATION_CONTRACTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar os contratos da organização',
  },
  {
    key: 'VIEW_ASSIGNED_DESK_CONTRACTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar os contratos ativos das mesas em que atua',
  },
  {
    key: 'VIEW_ALL_APPOINTMENTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todos os compromissos',
  },
  {
    key: 'VIEW_ORGANIZATION_APPOINTMENTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar os compromissos da organização',
  },
  {
    key: 'VIEW_OWN_APPOINTMENTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar apenas os próprios compromissos',
  },

  // Fase 1f do tracker #523 (#566): chave complementar da Fase 2. Nenhum caller a consulta
  // ainda; só o grupo Administrador a recebe (migração 20261128130000_rbac_1f_audit_worklogs). Não é GROUP_ONLY.
  {
    key: 'AUDIT_WORKLOGS',
    category: PermissionCategory.TECHNICAL,
    label: 'Auditar os apontamentos de um ticket',
  },

  // Fase 1g do tracker #523 (#571): chaves complementares do lote 2a5 (artigos e agenda). Nenhum caller as
  // consulta ainda; atribuídas pela migração 20261128140000_rbac_1g_article_agenda_keys. Nenhuma é GROUP_ONLY.
  {
    key: 'EDIT_ALL_KNOWLEDGE_ARTICLES',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar artigos da base de conhecimento de outros autores',
  },
  {
    key: 'VIEW_OTHER_USERS_APPOINTMENTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar a agenda de outro usuário',
  },
  {
    key: 'VIEW_INTERNAL_ABSENCES',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar ausências internas',
  },

  // Fase 1h do tracker #523 (#577): lista de agentes sem escopo de mesa (UsersService.findAgents).
  // A migração 1h a deu ao Administrador; a #711 (decisão do dono na #498) a deu também a Gerente de Atendimento
  // e Atendente, para a equipe inteira ver todos os atendentes no seletor. Clientes não a têm. Não é GROUP_ONLY.
  {
    key: 'VIEW_AGENT_DIRECTORY',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar a lista de agentes de todas as mesas',
  },

  // Fase 1i do tracker #523 (#588): chaves das decisões abertas (lote 2j). Nenhum caller as consulta ainda;
  // atribuídas pela migração 20261128160000_rbac_1i_decision_keys. Nenhuma é GROUP_ONLY.
  {
    key: 'RELEASE_PENDING_APPROVAL_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Liberar chamado em aprovação pendente',
  },
  {
    key: 'VIEW_ALLOWED_STATUSES',
    category: PermissionCategory.TECHNICAL,
    label: 'Receber a lista de status permitidos no chamado',
  },
  {
    key: 'CREATE_APPOINTMENTS_ON_AGENDA',
    category: PermissionCategory.TECHNICAL,
    label: 'Criar compromissos na agenda',
  },
];
