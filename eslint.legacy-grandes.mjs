// Arquivos de produção acima de 500 linhas em 2026-11-30, já formatados com Prettier (gerado por scripts/medir_qualidade.py).
// A lista só encolhe: ao refatorar um arquivo, remova-o daqui e ele passa a reprovar (erro).
// Adicionar arquivo novo aqui é proibido; código novo nasce abaixo do limite.
// Única exceção: 4 arquivos (contracts.service, permission-catalog, ReportsPage, TicketDetailPage)
// que a formatação em massa do #607 empurrou para acima de 500 linhas de código (24 -> 28).
export const arquivosLegados = [
  'apps/web/src/components/ds/EzEntityGrid.tsx',
  'apps/web/src/pages/OrganizationsPage.tsx',
  'apps/web/src/components/tickets/TicketWorklogs.tsx',
  'apps/api/src/tickets/tickets.service.ts',
  'apps/web/src/pages/SchedulePage.tsx',
  'apps/web/src/components/tickets/TicketKanban.tsx',
  'apps/web/src/pages/ServiceDesksPage.tsx',
  'apps/web/src/pages/DashboardPage.tsx',
  'apps/web/src/pages/KnowledgePage.tsx',
  'apps/web/src/pages/VaultPage.tsx',
  'apps/web/src/components/contracts/ContractViews.tsx',
  'apps/api/src/worklogs/worklogs.service.ts',
  'apps/web/src/pages/ContractsPage.tsx',
  'apps/api/src/reports/reports.service.ts',
  'apps/web/src/components/ds/EzRichText.tsx',
  'apps/web/src/components/tickets/TicketList.tsx',
  'apps/web/src/pages/UsersPage.tsx',
  'apps/web/src/pages/PermissionGroupsPage.tsx',
  'apps/web/src/pages/DocsPage.tsx',
  'apps/web/src/components/users/UserForm.tsx',
  'apps/web/src/pages/TechnicalGroupsPage.tsx',
  'apps/web/src/pages/MyAccountPage.tsx',
  'apps/api/src/users/users.service.ts',
  'apps/web/src/components/ds/EzEntityToolbar.tsx',
  'apps/api/src/contracts/contracts.service.ts',
  'apps/api/src/permission-groups/permission-catalog.ts',
  'apps/web/src/pages/ReportsPage.tsx',
  'apps/web/src/pages/TicketDetailPage.tsx',
];
