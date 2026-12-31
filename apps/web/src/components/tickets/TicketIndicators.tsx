import { CalendarDays } from 'lucide-react';
import { TicketEffort } from './TicketEffort';
import { DeadlineTimeline } from './DeadlineTimeline';
import type { Ticket } from '../../hooks/useTickets';
import { formatDateTime } from '../../lib/formatDateTime';
import { EzProgressBar, EzTag } from '../ds';
import { TicketDeadline } from './TicketDeadline';
import { formatWorklogMinutes } from './ticketWorklogsFormat';

const scheduleLabels = {
  CURRENT: 'Em atendimento agendado',
  UPCOMING: 'Agendado',
  ENDED: 'Agenda encerrada',
  NONE: 'Sem agenda',
};
function slaTime(ticket: Ticket, remaining: number | null) {
  if (ticket.slaPausedAt) return 'Pausado';
  if (remaining === null) return null;
  if (remaining === 0)
    return ticket.resolveSlaStatus === 'BREACHED'
      ? 'Prazo vencido'
      : 'Menos de 1 min';
  const duration = formatWorklogMinutes(Math.abs(remaining));
  if (remaining < 0) return duration + ' de atraso';
  return (
    (remaining === 1 || remaining === 60 ? 'Falta ' : 'Faltam ') + duration
  );
}

export function TicketIndicators({
  ticket,
  compact = false,
  kanban = false,
}: {
  ticket: Ticket;
  compact?: boolean;
  kanban?: boolean;
}) {
  const summary = ticket.indicators?.internal;
  if (!summary || ticket.status === 'RESOLVED' || ticket.status === 'CLOSED')
    return <TicketDeadline ticket={ticket} />;
  const { slaPercent, remainingMinutes, effectiveResponseDeadline } = summary;
  const breached = ticket.resolveSlaStatus === 'BREACHED';
  const responseLate = ticket.responseSlaStatus === 'BREACHED';
  const response = ticket.responseSlaStatus && effectiveResponseDeadline && (
    <span
      className={responseLate && !(kanban && breached) ? 'text-red-700' : ''}
    >
      {kanban && responseLate ? 'Resposta vencida' : 'Resposta'} ·{' '}
      {formatDateTime(effectiveResponseDeadline)}
    </span>
  );
  const risk = ticket.resolveSlaStatus === 'AT_RISK';
  return (
    <div
      className={
        'grid min-w-0 whitespace-normal text-xs tabular-nums text-gray-600 [overflow-wrap:anywhere] ' +
        (compact ? 'gap-0.5' : kanban ? 'gap-1' : 'gap-1.5')
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <TicketDeadline ticket={ticket} />
        {kanban && response}
        {summary.deadlineChange && (
          <EzTag
            label={
              summary.deadlineChange.origin === 'MANAGER'
                ? 'Redefinido'
                : 'Prazo técnico'
            }
            variant="ocean"
          />
        )}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        {slaPercent !== null && (
          <span>
            {kanban ? 'SLA de resolução' : 'SLA'} ·{' '}
            {slaPercent.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
          </span>
        )}
        <strong
          className={
            breached ? 'font-medium text-red-700' : 'font-medium text-gray-700'
          }
        >
          {slaTime(ticket, remainingMinutes)}
        </strong>
      </div>
      {slaPercent !== null && (
        <EzProgressBar
          aria-label="SLA consumido"
          aria-description={
            kanban ? 'Percentual do prazo de resolução consumido' : undefined
          }
          value={slaPercent}
          sizeClass={kanban ? 'h-1' : 'h-1.5'}
          colorClass={
            breached ? 'bg-red-600' : risk ? 'bg-yellow-500' : 'bg-brand-600'
          }
        />
      )}
      <DeadlineTimeline ticket={ticket} />
      {!kanban && response}
      {summary.effort !== undefined && <TicketEffort effort={summary.effort} />}
      {summary.schedule !== undefined && (
        <span className="flex items-center gap-1.5">
          <CalendarDays size={14} aria-hidden="true" />
          {summary.schedule === null
            ? 'Agenda indisponível'
            : scheduleLabels[summary.schedule]}
        </span>
      )}
      {summary.nextStep && (
        <div className="flex flex-wrap items-baseline gap-x-1.5 border-t border-gray-100 pt-1.5">
          <span>Próximo passo</span>
          <strong className="font-medium text-brand-700">
            {summary.nextStep}
          </strong>
        </div>
      )}
    </div>
  );
}
