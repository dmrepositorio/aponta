import { useState } from 'react';
import { useAuthStore } from './stores/authStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RequirePermission } from './components/RequirePermission';
import { RequireAnyPermission } from './components/RequireAnyPermission';
import { CreateTicketPage } from './pages/CreateTicketPage';
import { DashboardPage } from './pages/DashboardPage';
import { TicketsPage } from './pages/TicketsPage';
import { TicketAdvancedSearchPage } from './pages/TicketAdvancedSearchPage';
import { LoginPage } from './pages/LoginPage';
import { MyAccountPage } from './pages/MyAccountPage';
import { RegisterPage } from './pages/RegisterPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { ServiceDesksPage } from './pages/ServiceDesksPage';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { ReportsPage } from './pages/ReportsPage';
import { KnowledgePage } from './pages/KnowledgePage';
import { PublicCsatPage } from './pages/PublicCsatPage';
import { VaultPage } from './pages/VaultPage';
import { VaultAuditPage } from './pages/VaultAuditPage';
import { ContractsPage } from './pages/ContractsPage';
import { DocsPage } from './pages/DocsPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersPage } from './pages/UsersPage';
import { TechnicalGroupsPage } from './pages/TechnicalGroupsPage';
import { PermissionGroupsPage } from './pages/PermissionGroupsPage';
import { ScheduledJobsPage } from './pages/ScheduledJobsPage';
import { SchedulePage } from './pages/SchedulePage';
import { ReleasesRoute } from './pages/ReleasesPage';

// A troca de sessão precisa descartar também observadores com keepPreviousData.
export function App() {
  const user = useAuthStore((state) => state.user);
  return (
    <SessionApp
      key={JSON.stringify([user?.sub, user?.organizationId, user?.role])}
    />
  );
}

function SessionApp() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/definir-senha" element={<SetPasswordPage />} />
          <Route path="/avaliar/:token" element={<PublicCsatPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<TicketsPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/tickets" element={<TicketsPage />} />
              <Route
                path="/tickets/search"
                element={<TicketAdvancedSearchPage />}
              />
              <Route path="/tickets/new" element={<CreateTicketPage />} />
              <Route path="/tickets/:id" element={<TicketDetailPage />} />
              <Route path="/service-desks" element={<ServiceDesksPage />} />
              <Route
                path="/organizations"
                element={
                  <RequirePermission
                    permission="MANAGE_CLIENTS_AND_RESOURCE_GROUPS"
                    title="Clientes"
                  >
                    <OrganizationsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/reports"
                element={
                  <RequireAnyPermission
                    permissions={[
                      'VIEW_AGENT_REPORTS',
                      'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT',
                      'VIEW_ADMIN_REPORTS',
                    ]}
                    title="Relatórios"
                  >
                    <ReportsPage />
                  </RequireAnyPermission>
                }
              />
              <Route path="/knowledge" element={<KnowledgePage />} />
              <Route
                path="/vault"
                element={
                  <RequirePermission
                    permission="VIEW_PASSWORD_VAULT"
                    title="Cofre de Senhas"
                  >
                    <VaultPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/vault/audit"
                element={
                  <RequirePermission
                    permission="VIEW_PASSWORD_VAULT_AUDIT"
                    title="Auditoria do Cofre"
                  >
                    <VaultAuditPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/contracts"
                element={
                  <RequireAnyPermission
                    permissions={[
                      'VIEW_CONTRACTS_ADMIN',
                      'VIEW_CONTRACTS_CLIENT',
                    ]}
                    title="Contratos"
                  >
                    <ContractsPage />
                  </RequireAnyPermission>
                }
              />
              <Route path="/my-account" element={<MyAccountPage />} />
              <Route path="/docs" element={<DocsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route
                path="/settings/users"
                element={
                  <RequirePermission permission="MANAGE_USERS" title="Usuários">
                    <UsersPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/settings/technical-groups"
                element={
                  <RequirePermission
                    permission="MANAGE_USERS"
                    title="Grupos de atendentes"
                  >
                    <TechnicalGroupsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/settings/permission-groups"
                element={
                  <RequirePermission
                    permission="MANAGE_PERMISSION_GROUPS"
                    title="Grupos de permissões"
                  >
                    <PermissionGroupsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="/settings/scheduled-jobs"
                element={
                  <RequirePermission
                    permission="MANAGE_SCHEDULED_JOBS"
                    title="Tarefas agendadas"
                  >
                    <ScheduledJobsPage />
                  </RequirePermission>
                }
              />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/releases" element={<ReleasesRoute />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
