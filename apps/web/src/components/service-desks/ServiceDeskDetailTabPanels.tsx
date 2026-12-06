// Conteúdo de cada aba do detalhe da mesa (issue 666). A aba ativa é escolhida no `ServiceDeskDetail`.
import { MesaBasicsForm } from '../MesaDeskForms';
import { MesaFlagEditor } from '../MesaFlagEditor';
import { ServiceDeskEditor } from '../ServiceDeskEditor';
import { ServiceDeskSlaEditor } from '../ServiceDeskSlaEditor';
import { ticketSectionLabel } from '../../lib/mesaLabels';
import type { ServiceDesk } from './serviceDesksPageCommon';

// Informações básicas: dados da mesa e as chaves Ativa, Recebendo, Uso interno e Valorização.
export function ServiceDeskBasicsTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <div className="space-y-6">
      <MesaBasicsForm desk={activeDesk} />
      <MesaFlagEditor
        deskId={activeDesk.id}
        flags={[
          { key: 'active', label: 'Ativa' },
          {
            key: 'acceptingNewTickets',
            label: 'Recebendo novos tickets',
          },
          { key: 'internalUse', label: 'Uso interno' },
          {
            key: 'worklogsWithValuation',
            label: 'Apontamentos com valorização',
          },
        ]}
        values={activeDesk}
      />
    </div>
  );
}

// Clientes e SLA por prioridade.
export function ServiceDeskClientsTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <ServiceDeskSlaEditor
      deskId={activeDesk.id}
      initial={{
        organizations: activeDesk.organizations ?? [],
        slaCriticalResponseHours: activeDesk.slaCriticalResponseHours,
        slaCriticalResolveHours: activeDesk.slaCriticalResolveHours,
        slaHighResponseHours: activeDesk.slaHighResponseHours,
        slaHighResolveHours: activeDesk.slaHighResolveHours,
        slaMediumResponseHours: activeDesk.slaMediumResponseHours,
        slaMediumResolveHours: activeDesk.slaMediumResolveHours,
        slaLowResponseHours: activeDesk.slaLowResponseHours,
        slaLowResolveHours: activeDesk.slaLowResolveHours,
      }}
    />
  );
}

// Parâmetros: chaves gerais, de SLA e de revisão e avaliação.
export function ServiceDeskParamsTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={[
        {
          key: 'allowCrossDeskInteraction',
          label: 'Interação com outras mesas',
          group: 'Geral',
        },
        {
          key: 'allowCancelTicket',
          label: 'Permitir cancelar ticket',
          group: 'Geral',
        },
        {
          key: 'catalogRequiredOnOpen',
          label: "Mostrar o catálogo ao abrir (permite 'não catalogado')",
          group: 'Geral',
        },
        {
          key: 'openByAgentsOnly',
          label: 'Abertura só por atendentes',
          group: 'Geral',
        },
        {
          key: 'slaControlEnabled',
          label: 'Controle de SLA',
          group: 'SLA',
        },
        {
          key: 'allowAddSlaHours',
          label: 'Permitir adicionar horas ao SLA',
          group: 'SLA',
        },
        {
          key: 'allowPauseResumeSla',
          label: 'Permitir parar e retomar o SLA',
          group: 'SLA',
        },
        {
          key: 'reviewFlowEnabled',
          label: 'Fluxo de revisão',
          group: 'Revisão e avaliação',
        },
        {
          key: 'evaluationEnabled',
          label: 'Avaliação',
          group: 'Revisão e avaliação',
        },
      ]}
      values={activeDesk}
    />
  );
}

// Campos obrigatórios na abertura do ticket.
export function ServiceDeskRequiredTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={[
        {
          key: 'requireRequesterName',
          label: 'Nome do solicitante',
        },
        {
          key: 'requireRequesterEmail',
          label: 'E-mail do solicitante',
        },
        {
          key: 'requireRequesterPhone',
          label: 'Telefone do solicitante',
        },
        {
          key: 'requireRequesterExtension',
          label: 'Ramal do solicitante',
        },
        {
          key: 'requireResourceGroup',
          label: 'Grupo de recurso',
        },
        { key: 'requireAttachments', label: 'Anexos' },
      ]}
      values={activeDesk}
    />
  );
}

// Reabertura de tickets faturados e não faturados.
export function ServiceDeskReopenTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={[
        {
          key: 'allowReopenUnbilled',
          label: 'Permitir reabrir não faturados',
        },
        {
          key: 'allowReopenBilled',
          label: 'Permitir reabrir faturados',
        },
      ]}
      values={activeDesk}
    />
  );
}

// Revisão: notificação, lembrete e reaplicação na reabertura.
export function ServiceDeskReviewTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={[
        {
          key: 'reviewNotifyEmail',
          label: 'Notificar revisão por e-mail',
        },
        {
          key: 'reviewReminder',
          label: 'Lembrete de revisão',
        },
        {
          key: 'reviewReapplyReopen',
          label: 'Reaplicar revisão na reabertura',
        },
      ]}
      values={activeDesk}
    />
  );
}

// Prioridades habilitadas na mesa.
export function ServiceDeskPrioritiesTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (activeDesk.priorities ?? []).length === 0 ? (
    <p className="text-sm text-gray-500">
      Prioridades padrão são criadas ao cadastrar a mesa.
    </p>
  ) : (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={(activeDesk.priorities ?? []).map((priority) => ({
        key: priority.ticketPriority,
        label: priority.label,
      }))}
      values={Object.fromEntries(
        (activeDesk.priorities ?? []).map((priority) => [
          priority.ticketPriority,
          priority.enabled,
        ]),
      )}
      buildPayload={(draft) => ({
        priorities: (activeDesk.priorities ?? []).map((priority) => ({
          ticketPriority: priority.ticketPriority,
          enabled: draft[priority.ticketPriority],
        })),
      })}
    />
  );
}

// Seções do ticket habilitadas na mesa.
export function ServiceDeskSectionsTab({
  activeDesk,
}: {
  activeDesk: ServiceDesk;
}) {
  return (activeDesk.ticketSections ?? []).length === 0 ? (
    <p className="text-sm text-gray-500">
      Seções padrão são criadas ao cadastrar a mesa.
    </p>
  ) : (
    <MesaFlagEditor
      deskId={activeDesk.id}
      flags={(activeDesk.ticketSections ?? []).map((section) => ({
        key: section.key,
        label: ticketSectionLabel(section.key),
      }))}
      values={Object.fromEntries(
        (activeDesk.ticketSections ?? []).map((section) => [
          section.key,
          section.enabled,
        ]),
      )}
      buildPayload={(draft) => ({
        ticketSections: (activeDesk.ticketSections ?? []).map((section) => ({
          key: section.key,
          enabled: draft[section.key],
        })),
      })}
    />
  );
}

// Grupos de atendentes: as chaves de grupos listados e os agentes da mesa.
export function ServiceDeskGroupsTab({
  activeDesk,
  agents,
}: {
  activeDesk: ServiceDesk;
  agents: { id: string; name: string; email: string }[] | undefined;
}) {
  return (
    <div className="space-y-6">
      <MesaFlagEditor
        deskId={activeDesk.id}
        flags={[
          {
            key: 'listedGroupsOnly',
            label: 'Somente grupos listados',
          },
          {
            key: 'unlistedCanCreateTicket',
            label: 'Não listados podem criar ticket',
          },
        ]}
        values={activeDesk}
      />
      <ServiceDeskEditor desk={activeDesk} agents={agents ?? []} />
    </div>
  );
}
