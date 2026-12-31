import { useKanbanMove } from './TicketKanbanMove';
// Coluna aberta do quadro por status (issue 668).
import {
  Draggable,
  type DroppableProvided,
  type DroppableStateSnapshot,
} from '@hello-pangea/dnd';
import { ChevronLeft } from 'lucide-react';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import { EzTag } from '../ds';
import { statusLabels } from './TicketCard';
import { KANBAN_COLUMN_CLASS, collapseButtonClass } from './ticketKanbanCommon';
import {
  TicketKanbanCard,
  type TicketKanbanCardVisibleFields,
} from './TicketKanbanCard';
import { TicketKanbanNewTicketButton } from './TicketKanbanNewTicketButton';

export function TicketKanbanStatusColumn({
  density,
  provided,
  snapshot,
  col,
  grouped,
  toggleColumnCollapsed,
  isClient,
  visibleCardFields,
}: {
  density: 'compact' | 'regular';
  provided: DroppableProvided;
  snapshot: DroppableStateSnapshot;
  col: TicketStatus;
  grouped: Record<TicketStatus, Ticket[]>;
  toggleColumnCollapsed: (columnId: string, collapsed: boolean) => void;
  isClient: boolean;
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  const canMove = Boolean(useKanbanMove()) && !isClient;

  return (
    <div
      ref={provided.innerRef}
      {...provided.droppableProps}
      data-testid="kanban-column"
      data-column-id={col}
      data-density={density}
      className={`${KANBAN_COLUMN_CLASS} flex-col gap-3 rounded-lg border p-4 min-h-[500px] transition-colors ${
        snapshot.isDraggingOver
          ? 'border-brand-500 bg-brand-100/30 ring-1 ring-brand-200'
          : 'border-gray-200 bg-gray-80'
      }`}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => toggleColumnCollapsed(col, false)}
          className={collapseButtonClass}
          title="Recolher coluna"
          aria-label={`Recolher coluna ${statusLabels[col]}`}
          data-testid={`collapse-column-${col}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <h3
          tabIndex={-1}
          className="ez-focus flex-1 text-sm font-semibold text-gray-900"
        >
          {statusLabels[col]}
        </h3>
        <EzTag
          label={String(grouped[col].length)}
          variant="gray"
          className="!px-2 !py-0.5"
        />
      </div>

      <div className="flex flex-1 flex-col gap-3">
        {grouped[col].map((ticket, index) => (
          <Draggable
            key={ticket.id}
            draggableId={ticket.id}
            index={index}
            // Disable drag for clients or closed tickets if needed
            isDragDisabled={!canMove || ticket.status === 'CLOSED'}
          >
            {(provided, dragSnapshot) => (
              <div
                ref={provided.innerRef}
                {...provided.draggableProps}
                {...provided.dragHandleProps}
                className={`${dragSnapshot.isDragging ? 'opacity-70 rotate-2 scale-105' : ''} transition-transform`}
                style={provided.draggableProps.style}
              >
                <TicketKanbanCard
                  ticket={ticket}
                  visibleFields={visibleCardFields}
                  groupBy="status"
                />
              </div>
            )}
          </Draggable>
        ))}
        {provided.placeholder}
      </div>
      {!isClient && <TicketKanbanNewTicketButton />}
    </div>
  );
}
