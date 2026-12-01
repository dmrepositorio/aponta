import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const MANAGEMENT_PERMISSIONS: PermissionDefinition[] = [
  // Permissões de gestão
  {
    key: 'MANAGE_SCHEDULED_JOBS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar tarefas agendadas',
  },
  {
    key: 'MANAGE_PERMISSION_GROUPS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar grupos de permissão',
  },
  {
    key: 'MANAGE_USERS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar usuários',
  },
  {
    key: 'CREATE_USERS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Criar usuários',
  },
  {
    key: 'CHANGE_USER_ROLE',
    category: PermissionCategory.MANAGEMENT,
    label: 'Alterar o tipo do usuário',
  },
  {
    key: 'ACTIVATE_DEACTIVATE_USERS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Ativar e inativar usuários',
  },
  {
    key: 'SEND_USER_INVITES_AND_RESETS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Enviar convite e solicitar redefinição de senha',
  },
  {
    key: 'DISABLE_USER_TWO_FACTOR',
    category: PermissionCategory.MANAGEMENT,
    label: 'Desativar o segundo fator de outro usuário',
  },
  {
    key: 'MANAGE_SERVICE_CATALOGS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar catálogos de serviço',
  },
  {
    key: 'MANAGE_SERVICE_DESKS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar mesas de serviços',
  },
  {
    key: 'ACCESS_AGENT_SETTINGS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Acessar configurações de agente',
  },
  {
    key: 'REVIEW_REOPEN_CLOSED_TICKETS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Revisar e reabrir tickets fechados',
  },
  {
    key: 'EDIT_ORGANIZATION_SETTINGS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Editar configurações da organização',
  },
  {
    key: 'MANAGE_EMAIL_TICKETS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar tickets por e-mail',
  },
  {
    key: 'MANAGE_NEW_TICKET_AUTHORIZATION',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar autorização de novos tickets',
  },
  {
    key: 'VIEW_USERS_IN_AGENT_REPORTS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Visualizar usuários nos relatórios de atendentes',
  },
  {
    key: 'MANAGE_BULK_REMOTE_COMMANDS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar comandos remotos em massa',
  },
  {
    key: 'REMOVE_PUBLIC_TICKET_FILTERS',
    category: PermissionCategory.MANAGEMENT,
    label: 'Remover filtros de tickets públicos',
  },
  {
    key: 'MANAGE_TICKET_GROUP_TEMPLATES',
    category: PermissionCategory.MANAGEMENT,
    label: 'Gerenciar modelos de grupos de tickets',
  },
];
