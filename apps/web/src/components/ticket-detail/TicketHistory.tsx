import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/formatDateTime';
import type { TicketStatus } from '../../hooks/useTickets';
import { priorityLabels, statusLabels } from '../tickets/TicketCard';
import { EzAlert, EzButton, EzSpinner } from '../ds';

interface TicketAudit {
  id: string;
  action: string;
  prevVal: string | null;
  newVal: string | null;
  createdAt: string;
  user: { name: string } | null;
}

/**
 * Human-readable (pt-BR) labels for status/priority raw enum values, so
 * the audit trail shows "Aberto" rather than "OPEN" where applicable.
 */
function auditValueLabel(raw: string | null): string {
  if (raw === null) {
    return 'Nenhum';
  }
  if (raw in statusLabels) {
    return statusLabels[raw as TicketStatus];
  }
  if (raw in priorityLabels) {
    return priorityLabels[raw as keyof typeof priorityLabels];
  }
  return raw;
}

/**
 * Renders a single audit entry as a plain-language sentence, e.g.
 * "Status alterado de Aberto para Em Andamento".
 */
function describeAudit(audit: TicketAudit): string {
  const prev = auditValueLabel(audit.prevVal);
  const next = auditValueLabel(audit.newVal);
  switch (audit.action) {
    case 'WORKLOG_CANCELLED':
      return 'Apontamento cancelado';
    case 'PRE_APPOINTMENT_CANCELLED':
      return 'Pré-apontamento cancelado';
    case 'STATUS_CHANGED':
      return `Status alterado de ${prev} para ${next}`;
    case 'PRIORITY_CHANGED':
      return `Prioridade alterada de ${prev} para ${next}`;
    case 'ASSIGNED':
      return audit.prevVal
        ? 'Chamado reatribuído a outro atendente'
        : 'Chamado atribuído a um atendente';
    case 'UNASSIGNED':
      return 'Atendente removido do chamado';
    case 'STAGE_CHANGED':
      return 'Estágio do chamado alterado';
    case 'SERVICE_DESK_CHANGED':
      return 'Chamado movido para outro departamento';
    default:
      return audit.action;
  }
}

export function TicketHistory({ ticketId }: { ticketId: string }) {
  const history = useQuery({
    queryKey: ['tickets', ticketId, 'audits'],
    queryFn: async () =>
      (await api.get<TicketAudit[]>(`/tickets/${ticketId}/audits`)).data,
    // A API entrega do mais antigo ao mais recente. Não alterar o array do cache.
    select: (events) => events.slice().reverse(),
    retry: false,
  });
  const denied =
    isAxiosError(history.error) &&
    [403, 404].includes(history.error.response?.status ?? 0);
  return (
    <section data-testid="tab-panel-historico" className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-gray-900">
          Histórico de alterações
        </h2>
        <p className="mt-1 text-sm text-gray-600">Horário de Brasília</p>
      </div>
      {history.isPending ? (
        <EzSpinner label="Carregando histórico…" />
      ) : history.isError ? (
        <div className="space-y-3">
          <EzAlert variant="error">
            {denied
              ? 'Histórico indisponível para este chamado.'
              : 'Não foi possível carregar o histórico.'}
          </EzAlert>
          {!denied && (
            <EzButton
              variant="secondary"
              onClick={() => void history.refetch()}
              label="Tentar novamente"
            />
          )}
        </div>
      ) : !history.data.length ? (
        <p className="text-sm text-gray-600">
          Nenhuma alteração registrada ainda.
        </p>
      ) : (
        <ol
          aria-label="Alterações do chamado"
          className="ml-1.5 text-sm [overflow-wrap:anywhere]"
        >
          {history.data.map((event) => (
            <li
              key={event.id}
              className="relative border-l border-gray-200 pb-6 pl-5 last:border-transparent last:pb-0"
            >
              <span
                aria-hidden="true"
                className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-600"
              />
              <p className="font-medium text-gray-900">
                {describeAudit(event)}
              </p>
              <p className="mt-1 text-[13px] text-gray-600">
                <span>{event.user?.name ?? 'Sistema'}</span> ·{' '}
                <time dateTime={event.createdAt}>
                  {formatDateTime(event.createdAt)}
                </time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
