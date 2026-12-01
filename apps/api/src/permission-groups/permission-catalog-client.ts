import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const CLIENT_PERMISSIONS: PermissionDefinition[] = [
  // Permissões de cliente
  {
    key: 'ACCESS_CLIENT_PORTAL',
    category: PermissionCategory.CLIENT,
    label: 'Acessar o portal do cliente',
  },
  {
    key: 'UPLOAD_TICKET_ATTACHMENTS',
    category: PermissionCategory.CLIENT,
    label: 'Upload de anexos nos tickets',
  },
  {
    key: 'REMOVE_TICKET_ATTACHMENTS',
    category: PermissionCategory.CLIENT,
    label: 'Remover anexos nos tickets',
  },
  {
    key: 'VIEW_ALL_CLIENT_TICKETS',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar todos os tickets do cliente',
  },
  {
    key: 'REMOVE_REPLY_ATTACHMENTS',
    category: PermissionCategory.CLIENT,
    label: 'Remover anexos das respostas',
  },
  {
    key: 'REMOVE_REPLIES',
    category: PermissionCategory.CLIENT,
    label: 'Remover respostas',
  },
  {
    key: 'VIEW_LAST_30_DAYS_TICKETS_WIDGET',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar o widget de tickets nos últimos 30 dias',
  },
  {
    key: 'VIEW_TICKETS_BY_DESK_WIDGET',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar o widget de tickets por mesa',
  },
  {
    key: 'VIEW_CONTRACT_CONSUMPTION_WIDGET',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar o widget de gráfico de consumo de contrato',
  },
  {
    key: 'VIEW_WORKLOG_INFO',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar informações de apontamento',
  },
  {
    key: 'CANCEL_TICKETS',
    category: PermissionCategory.CLIENT,
    label: 'Poder cancelar tickets',
  },
  {
    key: 'VIEW_SLA_INFO',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar informações de SLA',
  },
  {
    key: 'VIEW_CUSTOM_FIELDS_INFO',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar informações de campos personalizados',
  },
  {
    key: 'VIEW_VALUATION_INFO',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar informações de valorização',
  },
  {
    key: 'VIEW_CHECKLIST_INFO',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar informações de checklist',
  },
  {
    key: 'VIEW_TICKET_HISTORY',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar o histórico dos tickets',
  },
  {
    key: 'OPEN_REQUESTS_AS_PRE_TICKETS',
    category: PermissionCategory.CLIENT,
    label: 'Abrir solicitações como pré-tickets',
  },
  {
    key: 'EDIT_CUSTOM_FIELDS',
    category: PermissionCategory.CLIENT,
    label: 'Editar campos personalizados',
  },
  {
    key: 'VIEW_RESOURCES_CLIENT',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar recursos',
  },
  {
    key: 'VIEW_KNOWLEDGE_BASE',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar base de conhecimento',
  },
  {
    key: 'VIEW_CONTRACTS_CLIENT',
    category: PermissionCategory.CLIENT,
    label: 'Visualizar contratos',
  },
  {
    key: 'OPEN_CHILD_TICKETS',
    category: PermissionCategory.CLIENT,
    label: 'Abrir tickets filhos',
  },
];
