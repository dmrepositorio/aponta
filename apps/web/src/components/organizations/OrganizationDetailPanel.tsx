import { EzEmptyCard, EzTabs } from '../ds';
import { OrganizationAgentGroupsSection } from './OrganizationAgentGroupsSection';
import { OrganizationBillingTab } from './OrganizationBillingTab';
import { OrganizationDesksSection } from './OrganizationDesksSection';
import { OrganizationDetailGeneralTab } from './OrganizationDetailGeneralTab';
import { OrganizationDetailSummary } from './OrganizationDetailSummary';
import { OrganizationUsersTab } from './OrganizationUsersTab';
import type {
  Organization,
  OrganizationDetail,
  OrganizationDetailTab,
  PendingConfirm,
} from './organizationsPageTypes';
import type { useOrganizationDetailPanel } from './useOrganizationDetailPanel';
import type { useOrganizationForms } from './useOrganizationForms';

interface OrganizationDetailPanelProps {
  orgDetail: OrganizationDetail;
  detailPanel: ReturnType<typeof useOrganizationDetailPanel>;
  organizationForms: ReturnType<typeof useOrganizationForms>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
  detailOrgId: string;
  orgs: Organization[] | undefined;
  isLoadingUsers: boolean;
}

export function OrganizationDetailPanel({
  orgDetail,
  detailPanel,
  organizationForms,
  setPendingConfirm,
  detailOrgId,
  orgs,
  isLoadingUsers,
}: OrganizationDetailPanelProps) {
  const {
    detailTab,
    setDetailTab,
    updateOrgMutation,
    clientUsers,
    userSearch,
    setUserSearch,
    attachUserMutation,
    availableDesksToLink,
    linkDeskId,
    setLinkDeskId,
    linkDeskMutation,
    unlinkDeskMutation,
    userOptions,
    newGroupMemberIds,
    setNewGroupMemberIds,
    createAgentGroupMutation,
    removeAgentGroupMutation,
    billingDraft,
    setBillingDraft,
  } = detailPanel;
  const { registerAgentGroup, handleAgentGroupSubmit, agentGroupErrors } =
    organizationForms;

  return (
    <div className="p-5 space-y-5">
      <OrganizationDetailSummary
        orgDetail={orgDetail}
        updateOrgMutation={updateOrgMutation}
        setPendingConfirm={setPendingConfirm}
      />

      <EzTabs
        tabs={[
          { id: 'general', label: 'Geral' },
          { id: 'users', label: 'Usuários' },
          { id: 'resources', label: 'Recursos' },
          { id: 'relationships', label: 'Mesas e grupos' },
          { id: 'billing', label: 'Faturamento' },
        ]}
        activeTab={detailTab}
        onChange={(tabId) => setDetailTab(tabId as OrganizationDetailTab)}
      />

      {detailTab === 'general' && (
        <OrganizationDetailGeneralTab
          orgDetail={orgDetail}
          detailPanel={detailPanel}
          organizationForms={organizationForms}
          setPendingConfirm={setPendingConfirm}
        />
      )}

      {detailTab === 'users' && (
        <OrganizationUsersTab
          orgDetail={orgDetail}
          detailOrgId={detailOrgId}
          orgs={orgs}
          clientUsers={clientUsers}
          isLoadingUsers={isLoadingUsers}
          userSearch={userSearch}
          setUserSearch={setUserSearch}
          attachUserMutation={attachUserMutation}
          setPendingConfirm={setPendingConfirm}
        />
      )}

      {detailTab === 'resources' && (
        <EzEmptyCard
          title="Nenhum recurso cadastrado"
          description="O Aponta ainda não possui um módulo de Recursos (ativos/equipamentos) por cliente. Esta aba ainda não tem funcionalidade."
        />
      )}

      {detailTab === 'relationships' && (
        <div className="space-y-6">
          <OrganizationDesksSection
            orgDetail={orgDetail}
            availableDesksToLink={availableDesksToLink}
            linkDeskId={linkDeskId}
            setLinkDeskId={setLinkDeskId}
            linkDeskMutation={linkDeskMutation}
            unlinkDeskMutation={unlinkDeskMutation}
          />
          <OrganizationAgentGroupsSection
            orgDetail={orgDetail}
            userOptions={userOptions}
            newGroupMemberIds={newGroupMemberIds}
            setNewGroupMemberIds={setNewGroupMemberIds}
            registerAgentGroup={registerAgentGroup}
            handleAgentGroupSubmit={handleAgentGroupSubmit}
            agentGroupErrors={agentGroupErrors}
            createAgentGroupMutation={createAgentGroupMutation}
            removeAgentGroupMutation={removeAgentGroupMutation}
            setPendingConfirm={setPendingConfirm}
          />
        </div>
      )}

      {detailTab === 'billing' && (
        <OrganizationBillingTab
          orgDetail={orgDetail}
          billingDraft={billingDraft}
          setBillingDraft={setBillingDraft}
          updateOrgMutation={updateOrgMutation}
        />
      )}
    </div>
  );
}
