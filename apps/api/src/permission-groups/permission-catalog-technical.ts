import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const TECHNICAL_PERMISSIONS: PermissionDefinition[] = [
  // Permissões técnicas
  {
    key: 'VIEW_AND_OPEN_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar e abrir tickets',
  },
  {
    key: 'CREATE_EDIT_WORKLOGS',
    category: PermissionCategory.TECHNICAL,
    label: 'Criar e editar apontamentos',
  },
  {
    key: 'EDIT_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar tickets',
  },
  {
    key: 'CHANGE_PRIORITY_AND_DISABLE_SLA',
    category: PermissionCategory.TECHNICAL,
    label: 'Mudar a prioridade e desativar SLA dos tickets',
  },
  {
    key: 'RECEIVE_WORKLOG_AUTOCLOSE_ALERT',
    category: PermissionCategory.TECHNICAL,
    label: 'Receber aviso de cronômetro encerrado automaticamente',
  },
  {
    key: 'RELEASE_WORKLOG_WITHOUT_SCHEDULE',
    category: PermissionCategory.TECHNICAL,
    label: 'Liberar apontamento sem agenda',
  },
  {
    key: 'APPROVE_WORKLOG_ENTRY',
    category: PermissionCategory.TECHNICAL,
    label: 'Liberar lançamento de apontamento fora da regra',
  },
  {
    key: 'APPROVE_WORKLOG_SYSTEM_CLOSED',
    category: PermissionCategory.TECHNICAL,
    label: 'Liberar cronômetro encerrado pelo sistema',
  },
  {
    key: 'EDIT_WORKLOG_START_TIME',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar hora inicial e final do apontamento',
  },
  {
    key: 'LAUNCH_WORKLOG_GUARANTEE',
    category: PermissionCategory.TECHNICAL,
    label: 'Lançar garantia em apontamentos',
  },
  {
    key: 'ADD_REMOVE_VALUATION_ON_OPEN_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Inserir e remover valorização em tickets abertos',
  },
  {
    key: 'REMOTE_ACCESS',
    category: PermissionCategory.TECHNICAL,
    label: 'Acesso remoto',
  },
  {
    key: 'EDIT_ALL_WORKLOGS',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar apontamentos de todos',
  },
  {
    key: 'VIEW_ADD_INTERNAL_COMMUNICATION',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar e adicionar mensagens na comunicação interna',
  },
  {
    key: 'MANAGE_KNOWLEDGE_BASE',
    category: PermissionCategory.TECHNICAL,
    label: 'Gerenciar base de conhecimento',
  },
  {
    key: 'PAUSE_RESUME_SLA',
    category: PermissionCategory.TECHNICAL,
    label: 'Pausar e retomar SLA',
  },
  {
    key: 'VIEW_TICKETS_NOT_RESPONSIBLE_FOR',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar tickets em que eu não sou o responsável',
  },
  {
    key: 'ACCESS_CHAT',
    category: PermissionCategory.TECHNICAL,
    label: 'Acessar o chat',
  },
  {
    key: 'CREATE_TICKET_SCHEDULING',
    category: PermissionCategory.TECHNICAL,
    label: 'Criar agendamento de tickets',
  },
  // DMTE-128: MANAGE_PASSWORD_VAULT cobria leitura+revelação+escrita+
  // auditoria sob uma única chave, dando a quem a tivesse (AGENT/
  // AGENT_MASTER) CRUD completo de credenciais e acesso à trilha de
  // auditoria. Dividida em 3 chaves granulares (ver seed.ts para quem
  // recebe cada uma).
  {
    key: 'VIEW_PASSWORD_VAULT',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar e revelar senhas do cofre',
  },
  {
    key: 'MANAGE_PASSWORD_VAULT',
    category: PermissionCategory.TECHNICAL,
    label:
      'Gerenciar cofre de senhas (criar/editar/excluir pastas e credenciais)',
  },
  {
    key: 'VIEW_PASSWORD_VAULT_AUDIT',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar trilha de auditoria do cofre de senhas',
  },
  {
    key: 'VIEW_ALL_SCHEDULES',
    category: PermissionCategory.TECHNICAL,
    label: 'Visualizar todas as agendas',
  },
  {
    key: 'MANAGE_REQUESTERS_AND_CLIENT_USERS',
    category: PermissionCategory.TECHNICAL,
    label: 'Gerenciar solicitantes e usuários clientes',
  },
  {
    key: 'MANAGE_PRE_WORKLOGS',
    category: PermissionCategory.TECHNICAL,
    label: 'Gerenciar pré-apontamentos',
  },
  {
    key: 'ACCESS_PRE_TICKETS',
    category: PermissionCategory.TECHNICAL,
    label: 'Acessar pré-tickets',
  },
  {
    key: 'EDIT_PUBLIC_TICKET_FILTERS',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar filtros de tickets públicos',
  },
  {
    key: 'CREATE_GITHUB_REPOSITORIES',
    category: PermissionCategory.TECHNICAL,
    label: 'Criar repositórios privados no GitHub por modelo',
  },
  {
    key: 'MANAGE_JIRA_GITHUB_ISSUES',
    category: PermissionCategory.TECHNICAL,
    label: 'Abrir e manipular issues no Jira e Github',
  },
  {
    key: 'MANAGE_TEMPLATES',
    category: PermissionCategory.TECHNICAL,
    label: 'Gerenciar modelos',
  },
  {
    key: 'EDIT_SERVICE_CATALOG_ON_CLOSED_TICKET',
    category: PermissionCategory.TECHNICAL,
    label: 'Editar catálogo de serviços de um ticket fechado',
  },
  {
    key: 'MANAGE_CHECKLISTS',
    category: PermissionCategory.TECHNICAL,
    label: 'Gerenciar checklists',
  },
  {
    key: 'CANCEL_CHATS',
    category: PermissionCategory.TECHNICAL,
    label: 'Cancelar chats',
  },
];
