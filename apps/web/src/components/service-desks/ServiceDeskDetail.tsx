// Detalhe da mesa: abas, aviso de alteração não salva e o painel da aba ativa (issue 666).
import { BusinessHoursEditor } from '../BusinessHoursEditor';
import { MesaStatusForm } from '../MesaDeskForms';
import { MesaStagesEditor } from '../MesaStagesEditor';
import { EzCardItem, EzTabs, ezTabId, ezTabPanelId } from '../ds';
import type { ServiceDesk } from './serviceDesksPageCommon';
import {
  ServiceDeskBasicsTab,
  ServiceDeskClientsTab,
  ServiceDeskGroupsTab,
  ServiceDeskParamsTab,
  ServiceDeskPrioritiesTab,
  ServiceDeskRequiredTab,
  ServiceDeskReopenTab,
  ServiceDeskReviewTab,
  ServiceDeskSectionsTab,
} from './ServiceDeskDetailTabPanels';

const MESA_TABS_ID = 'mesa-tabs';

export function ServiceDeskDetail({
  activeDesk,
  activeTab,
  setActiveTab,
  guard,
  hasPending,
  agents,
}: {
  activeDesk: ServiceDesk;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  guard: (action: () => void) => void;
  hasPending: boolean;
  agents: { id: string; name: string; email: string }[] | undefined;
}) {
  const mesaTabs = [
    { id: 'basics', label: 'Informações básicas' },
    { id: 'params', label: 'Parâmetros' },
    { id: 'required', label: 'Campos obrigatórios' },
    { id: 'priorities', label: 'Prioridades' },
    { id: 'clients', label: 'Clientes' },
    { id: 'groups', label: 'Grupos de atendentes' },
    { id: 'stages', label: 'Estágio' },
    { id: 'status', label: 'Status' },
    { id: 'reopen', label: 'Reabertura' },
    { id: 'sections', label: 'Seções do ticket' },
    { id: 'review', label: 'Revisão' },
    { id: 'hours', label: 'Expediente' },
  ];

  return (
    <div className="space-y-4">
      <EzTabs
        variant="pills"
        tabs={mesaTabs}
        activeTab={activeTab}
        onChange={(tabId) => {
          if (String(tabId) !== activeTab)
            guard(() => setActiveTab(String(tabId)));
        }}
        idPrefix={MESA_TABS_ID}
      />
      <div aria-live="polite">
        {hasPending && (
          <p className="flex items-center gap-2 text-sm text-gray-700">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-brand-600"
            />
            Alterações não salvas nesta aba.
          </p>
        )}
      </div>
      <EzCardItem
        flat
        className="p-5 md:p-6"
        role="tabpanel"
        id={ezTabPanelId(MESA_TABS_ID, activeTab)}
        aria-labelledby={ezTabId(MESA_TABS_ID, activeTab)}
      >
        {activeTab === 'basics' && (
          <ServiceDeskBasicsTab activeDesk={activeDesk} />
        )}
        {activeTab === 'clients' && (
          <ServiceDeskClientsTab activeDesk={activeDesk} />
        )}
        {activeTab === 'groups' && (
          <ServiceDeskGroupsTab activeDesk={activeDesk} agents={agents} />
        )}
        {activeTab === 'hours' && (
          <BusinessHoursEditor serviceDeskId={activeDesk.id} />
        )}
        {activeTab === 'params' && (
          <ServiceDeskParamsTab activeDesk={activeDesk} />
        )}
        {activeTab === 'required' && (
          <ServiceDeskRequiredTab activeDesk={activeDesk} />
        )}
        {activeTab === 'reopen' && (
          <ServiceDeskReopenTab activeDesk={activeDesk} />
        )}
        {activeTab === 'priorities' && (
          <ServiceDeskPrioritiesTab activeDesk={activeDesk} />
        )}
        {activeTab === 'sections' && (
          <ServiceDeskSectionsTab activeDesk={activeDesk} />
        )}
        {activeTab === 'stages' && <MesaStagesEditor deskId={activeDesk.id} />}
        {activeTab === 'status' && <MesaStatusForm desk={activeDesk} />}
        {activeTab === 'review' && (
          <ServiceDeskReviewTab activeDesk={activeDesk} />
        )}
      </EzCardItem>
    </div>
  );
}
