import { refreshTicketIndicators } from '../../hooks/ticketIndicatorRefresh';
import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/formatDateTime';
import { useAuthStore } from '../../stores/authStore';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import { statusLabels } from './TicketCard';
import { TicketPriorityTag, TicketStatusTag } from './TicketTags';
import { SlaBadge } from './SlaBadge';
import { SlaProgress } from './SlaProgress';
import { TicketParentChild } from './TicketParent';
import { RichContentView } from './RichContentView';
import { EzAlert, EzDialog, EzSearchSelect, EzSelect, EzToast } from '../ds';

/** Status finais: escolher um deles pede confirmação. */
const CONFIRMED_STATUSES: TicketStatus[] = ['RESOLVED', 'CLOSED'];

interface AssigneePickerProps {
  options: { value: string; label: string }[];
  value: string;
  disabled: boolean;
  hasAssignee: boolean;
  onAssign: (agentId: string) => void;
  onUnassign: () => void;
}

function AssigneePicker({
  options,
  value,
  disabled,
  hasAssignee,
  onAssign,
  onUnassign,
}: AssigneePickerProps) {
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
      <label htmlFor="assignee" className="whitespace-nowrap text-gray-500">
        Atribuído a:
      </label>
      <EzSearchSelect
        id="assignee"
        aria-label="Atribuído a:"
        variant="compact"
        className="min-w-[10rem] flex-1 sm:min-w-[16rem]"
        placeholder="Buscar atendente…"
        value={value}
        disabled={disabled}
        options={options}
        onChange={onAssign}
      />
      {hasAssignee && (
        <button
          type="button"
          aria-label="Desatribuir chamado"
          className="text-xs text-gray-400 hover:text-gray-700 disabled:opacity-40"
          disabled={disabled}
          onClick={onUnassign}
        >
          Desatribuir
        </button>
      )}
    </div>
  );
}

interface TicketDetailProps {
  ticket: Ticket;
}

export function TicketDetail({ ticket }: TicketDetailProps) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const isAgentOrAdmin = ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(
    user?.role as string,
  );

  const { data: agents = [] } = useQuery({
    queryKey: ['agents', ticket.serviceDeskId],
    queryFn: async () => {
      const res = await api.get<{ id: string; name: string }[]>(
        `/users/agents?deskId=${ticket.serviceDeskId}`,
      );
      return res.data;
    },
    enabled: isAgentOrAdmin,
  });

  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const assignMutation = useMutation({
    mutationFn: (agentId: string) =>
      api.patch(`/tickets/${ticket.id}/assign`, { agentId }),
    onSuccess: (_data, agentId) => {
      queryClient.invalidateQueries({ queryKey: ['tickets', ticket.id] });
      void refreshTicketIndicators(queryClient);
      const agentName = agents.find((agent) => agent.id === agentId)?.name;
      if (agentName) setNotice(`Chamado atribuído a ${agentName}`);
    },
  });

  // Desatribuição é ação explícita; agentId vazio não é aceito pelo DTO (DET-17 / issue 708).
  const unassignMutation = useMutation({
    mutationFn: () => api.patch(`/tickets/${ticket.id}/unassign`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets', ticket.id] });
      void refreshTicketIndicators(queryClient);
      setNotice('Chamado desatribuído');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: TicketStatus) =>
      api.patch(`/tickets/${ticket.id}/status`, { status }),
    onSuccess: (_data, status) => {
      queryClient.invalidateQueries({ queryKey: ['tickets', ticket.id] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      setNotice(`Status alterado para ${statusLabels[status]}`);
    },
  });

  // Resolvido e Fechado pedem confirmação antes do PATCH; a API continua sendo quem valida.
  const [pendingStatus, setPendingStatus] = useState<TicketStatus | null>(null);
  const handleStatusChange = (status: TicketStatus) => {
    if (CONFIRMED_STATUSES.includes(status)) {
      setPendingStatus(status);
      return;
    }
    statusMutation.mutate(status);
  };
  const confirmStatusChange = () => {
    if (pendingStatus) statusMutation.mutate(pendingStatus);
    setPendingStatus(null);
  };

  // Só o status atual e as transições que a API devolveu; sem allowedStatuses (API antiga), lista completa.
  const statusOptions = (Object.keys(statusLabels) as TicketStatus[]).filter(
    (st) =>
      !ticket.allowedStatuses ||
      st === ticket.status ||
      ticket.allowedStatuses.includes(st),
  );

  const statusErrorMessage = statusMutation.isError
    ? 'Não foi possível alterar o status deste chamado. Verifique se a transição é permitida (ex.: é preciso passar por "Em Andamento" antes de "Resolvido").'
    : null;

  const customer = ticket.commercialOrganization;
  const customerLabel = customer
    ? [customer.acronym?.trim().toUpperCase(), customer.name]
        .filter(Boolean)
        .join(' · ')
    : 'Não informado';
  // Pausa = slaPausedAt definido e chamado não terminal, o mesmo critério do SlaProgress.
  const slaPaused =
    !['RESOLVED', 'CLOSED'].includes(ticket.status) && !!ticket.slaPausedAt;

  return (
    <div className="space-y-4">
      {isAgentOrAdmin && customer !== undefined && (
        <dl className="flex items-baseline gap-2 text-sm">
          <dt className="text-gray-500">Cliente</dt>
          <dd className="min-w-0 break-words font-semibold text-gray-900">
            {customerLabel}
          </dd>
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!isAgentOrAdmin ? (
            <TicketStatusTag status={ticket.status} />
          ) : (
            <EzSelect
              id="ticket-status"
              aria-label="Status"
              variant="compact"
              className="w-auto min-w-[10rem]"
              value={ticket.status}
              disabled={statusMutation.isPending}
              onChange={(e) =>
                handleStatusChange(e.target.value as TicketStatus)
              }
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {statusLabels[st]}
                </option>
              ))}
            </EzSelect>
          )}
          <TicketPriorityTag priority={ticket.priority} />
        </div>

        {isAgentOrAdmin && (
          <AssigneePicker
            options={agents.map((agent) => ({
              value: agent.id,
              label: agent.name,
            }))}
            value={ticket.agentId || ''}
            disabled={assignMutation.isPending || unassignMutation.isPending}
            hasAssignee={!!ticket.agentId}
            onAssign={(agentId) => assignMutation.mutate(agentId)}
            onUnassign={() => unassignMutation.mutate()}
          />
        )}
      </div>
      <div className="text-sm text-gray-900">
        <RichContentView content={ticket.description} />
      </div>

      {statusErrorMessage && (
        <EzAlert variant="error" role="alert">
          {statusErrorMessage}
        </EzAlert>
      )}
      {assignMutation.isError && (
        <EzAlert variant="error" role="alert">
          Não foi possível atribuir o chamado. Tente novamente.
        </EzAlert>
      )}
      <EzDialog
        open={pendingStatus !== null}
        title="Confirmar mudança de status"
        message={`O status do chamado passará para ${pendingStatus ? statusLabels[pendingStatus] : ''}.`}
        variant="warning"
        onConfirm={confirmStatusChange}
        onCancel={() => setPendingStatus(null)}
      />
      {notice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <div>
            <EzToast
              variant="success"
              title={notice}
              onClose={() => setNotice(null)}
            />
          </div>
        </div>
      )}

      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div className="space-y-1">
          <dt className="font-medium text-gray-500">Prazo de resposta</dt>
          <dd className="flex items-center gap-2 text-gray-900">
            {ticket.responseDeadline
              ? formatDateTime(ticket.responseDeadline)
              : 'Não definido'}
            <SlaBadge
              status={ticket.responseSlaStatus}
              label="SLA"
              paused={slaPaused}
            />
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="font-medium text-gray-500">Prazo de resolução</dt>
          <dd className="flex items-center gap-2 text-gray-900">
            {ticket.resolveDeadline
              ? formatDateTime(ticket.resolveDeadline)
              : 'Não definido'}
            <SlaBadge
              status={ticket.resolveSlaStatus}
              label="SLA"
              paused={slaPaused}
            />
          </dd>
        </div>
      </dl>
      <SlaProgress ticket={ticket} />

      {isAgentOrAdmin && <TicketParentChild ticket={ticket} />}
    </div>
  );
}

export default TicketDetail;
