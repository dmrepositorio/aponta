// Quadro somente leitura agrupado por Responsável ou Prioridade (D6c) (issue 668).
import type { ReactNode } from 'react';
import type { Ticket } from '../../hooks/useTickets';
import { EzTag } from '../ds';
import { KANBAN_BOARD_CLASS, KANBAN_COLUMN_CLASS } from './ticketKanbanCommon';
import {
  TicketKanbanCard,
  type TicketKanbanCardVisibleFields,
} from './TicketKanbanCard';

export function TicketKanbanDynamicBoard({
  toolbar,
  dynamicColumns,
  visibleCardFields,
}: {
  toolbar: ReactNode;
  dynamicColumns: { id: string; label: string; tickets: Ticket[] }[];
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  return (
    <div className="space-y-3">
      {toolbar}
      <div data-testid="kanban-board" className={KANBAN_BOARD_CLASS}>
        {dynamicColumns.map((col) => (
          <div
            key={col.id}
            data-testid="kanban-column"
            className={`${KANBAN_COLUMN_CLASS} flex-col gap-3 rounded-lg border border-gray-200 bg-gray-80 p-4 min-h-[500px]`}
          >
            <div className="flex items-center justify-between">
              <h3 className="flex-1 text-sm font-semibold text-gray-900">
                {col.label}
              </h3>
              <EzTag
                label={String(col.tickets.length)}
                variant="gray"
                className="!px-2 !py-0.5"
              />
            </div>
            <div className="flex flex-1 flex-col gap-3">
              {col.tickets.map((ticket) => (
                <TicketKanbanCard
                  key={ticket.id}
                  ticket={ticket}
                  visibleFields={visibleCardFields}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
