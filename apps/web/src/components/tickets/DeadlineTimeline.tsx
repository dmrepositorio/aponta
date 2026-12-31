import type { Ticket } from '../../hooks/useTickets';
import { formatDateTime } from '../../lib/formatDateTime';

export function DeadlineTimeline({ ticket }: { ticket: Ticket }) {
  const summary = ticket.indicators?.internal;
  const deadline = ticket.indicators?.effectiveResolveDeadline;
  const previous = summary?.deadlineChange?.previousDeadline;
  if (!summary || !deadline || !previous) return null;
  // Uma antecipação pode deixar o prazo anterior depois do vigente.
  const events = [
    { label: 'Abertura', date: ticket.createdAt },
    { label: 'Agora', date: summary.asOf },
    { label: 'Anterior', date: previous },
    { label: 'Vigente', date: deadline },
  ].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  return (
    <ol
      aria-label="Linha do tempo do prazo"
      className="ml-1 border-l border-gray-200"
    >
      {events.map(({ label, date }) => (
        <li
          key={label}
          className="relative flex flex-wrap items-baseline justify-between gap-x-1 pl-3 leading-4"
        >
          <span
            aria-hidden="true"
            className={
              'absolute -left-[3px] top-1.5 size-[5px] rounded-full ' +
              (label === 'Agora' ? 'bg-brand-600' : 'bg-gray-400')
            }
          />
          <span>{label}</span>
          <time
            dateTime={date}
            className={label === 'Vigente' ? 'font-medium text-gray-900' : ''}
          >
            {formatDateTime(date)}
          </time>
        </li>
      ))}
    </ol>
  );
}
