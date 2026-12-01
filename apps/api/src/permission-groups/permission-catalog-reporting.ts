import {
  PermissionCategory,
  PermissionDefinition,
} from './permission-definition';

// Bloco do PERMISSION_CATALOG (permission-catalog.ts), na ordem original das entradas.
export const REPORTING_PERMISSIONS: PermissionDefinition[] = [
  // Permissões de relatório
  {
    key: 'VIEW_ADMIN_REPORTS',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatórios administrativos',
  },
  {
    key: 'VIEW_AGENT_REPORTS',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatórios dos atendentes',
  },
  {
    key: 'VIEW_RESOURCE_INVENTORY_REPORTS',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatórios de inventário dos recursos',
  },
  {
    key: 'VIEW_CUSTOM_REPORTS',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatórios personalizados',
  },
  {
    key: 'MANAGE_CUSTOM_REPORTS',
    category: PermissionCategory.REPORTING,
    label: 'Gerenciar relatórios personalizados',
  },
  {
    key: 'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatório extrato consumo cliente',
  },
  {
    key: 'VIEW_EXTRA_VALUATION_REPORT',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatório de valorização extra',
  },
  {
    key: 'VIEW_CONTRACT_CONSUMPTION_CHART_REPORT',
    category: PermissionCategory.REPORTING,
    label: 'Visualizar relatório gráfico consumo contrato',
  },
  {
    key: 'ACCESS_CHAT_INDICATORS',
    category: PermissionCategory.REPORTING,
    label: 'Acessar indicadores de chat',
  },
  {
    key: 'EXPORT_DATA',
    category: PermissionCategory.REPORTING,
    label: 'Exportar dados',
  },
];
