import { TicketDeadline } from './TicketDeadline';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import { useOpenInTab } from '../../contexts/TabsContext';
import { statusLabels } from './TicketCard';
import { ticketPath, ticketTabTitle } from './TicketListCells';

const groups = ['Aguardando você', 'Em acompanhamento', 'Finalizados'];
function groupIndex(status: TicketStatus) {
  if (status === 'PENDING_CUSTOMER') return 0;
  if (status === 'RESOLVED' || status === 'CLOSED') return 2;
  return 1;
}
export function CustomerTicketTracker({
  tickets,
  partial,
}: {
  tickets: Ticket[];
  partial: boolean;
}) {
  const open = useOpenInTab();
  return (
    <section aria-label="Acompanhamento">
      {partial && (
        <p className="mb-2 text-xs text-gray-600">
          Agrupando os {tickets.length} chamados desta página.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-3">
        {groups.map((label, index) => {
          const entries = tickets.filter((t) => groupIndex(t.status) === index);
          return (
            <section key={label} className="min-w-0 rounded-lg bg-gray-80 p-3">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold text-gray-900">
                {label}{' '}
                <span className="rounded bg-gray-100 px-1.5 text-xs text-gray-700">
                  {entries.length}
                </span>
              </h2>
              {entries.length === 0 && (
                <p className="mt-2 text-[13px] text-gray-600">
                  Nenhum chamado nesta etapa.
                </p>
              )}
              {entries.map((t) => (
                <Link
                  key={t.id}
                  to={ticketPath(t)}
                  className="ez-focus mt-2 grid gap-1.5 rounded-lg border border-gray-200 bg-surface p-3 text-[13px] text-gray-700 [overflow-wrap:anywhere] hover:border-brand-500"
                  onClick={(event) => {
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.altKey ||
                      event.shiftKey ||
                      event.button !== 0
                    )
                      return;
                    event.preventDefault();
                    open(ticketPath(t), ticketTabTitle(t));
                  }}
                >
                  <span className="flex items-center justify-between font-mono text-xs text-brand-700">
                    {t.protocol}
                    <ChevronRight size={16} />
                  </span>
                  <strong className="text-[15px] font-semibold text-gray-900">
                    {t.title}
                  </strong>
                  <span>{statusLabels[t.status]}</span>
                  {t.indicators && <TicketDeadline ticket={t} />}
                </Link>
              ))}
            </section>
          );
        })}
      </div>
    </section>
  );
}
