import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const ADMINISTRATIVE_PERMISSIONS: PermissionDefinition[] = [
  // Permissões administrativas
  {
    key: 'VIEW_CLIENTS_AND_RESOURCE_GROUPS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar clientes e grupos de recursos',
  },
  {
    key: 'MANAGE_CLIENTS_AND_RESOURCE_GROUPS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar clientes e grupos de recursos',
  },
  {
    key: 'VIEW_CONTRACTS_ADMIN',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar contratos',
  },
  {
    key: 'MANAGE_CONTRACTS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar contratos',
  },
  {
    key: 'VIEW_RESOURCES_ADMIN',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar recursos',
  },
  {
    key: 'MANAGE_RESOURCES',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar recursos',
  },
  {
    key: 'MANAGE_TRAVEL',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar deslocamentos',
  },
  {
    key: 'EDIT_CLOSED_TICKETS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Editar tickets fechados',
  },
  {
    key: 'DELETE_TICKETS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Excluir tickets',
  },
  {
    key: 'MANAGE_BILLING',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar faturamento',
  },
  {
    key: 'MANAGE_BACKUP_RESOURCES',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar recursos de backup',
  },
  {
    key: 'ADD_SLA_TIME',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Adicionar tempo de SLA',
  },
  {
    key: 'VIEW_TICKET_VALUES',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Visualizar valores dos tickets',
  },
  {
    key: 'MANAGE_INTEGRATIONS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar integrações',
  },
  {
    key: 'ACCESS_DATA_WAREHOUSES',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Acessar Data Warehouses',
  },
  {
    key: 'MANAGE_SCHEDULES_ADMIN',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar agendas',
  },
  {
    key: 'MANAGE_CUSTOM_FIELDS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar campos personalizados',
  },
  {
    key: 'MANAGE_CAMPAIGNS',
    category: PermissionCategory.ADMINISTRATIVE,
    label: 'Gerenciar campanhas',
  },
];
