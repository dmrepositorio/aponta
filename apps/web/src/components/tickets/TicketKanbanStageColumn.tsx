import { useKanbanMove } from './TicketKanbanMove';
// Coluna aberta do quadro por estágio (issue 668).
import {
  Draggable,
  type DroppableProvided,
  type DroppableStateSnapshot,
} from '@hello-pangea/dnd';
import { ChevronLeft } from 'lucide-react';
import type { Ticket } from '../../hooks/useTickets';
import { EzTag } from '../ds';
import { cn } from '../ds/utils';
import {
  KANBAN_COLUMN_CLASS,
  NO_STAGE_COLUMN_ID,
  collapseButtonClass,
} from './ticketKanbanCommon';
import {
  TicketKanbanCard,
  type TicketKanbanCardVisibleFields,
} from './TicketKanbanCard';
import { TicketKanbanNewTicketButton } from './TicketKanbanNewTicketButton';

export function TicketKanbanStageColumn({
  density,
  provided,
  snapshot,
  col,
  dropDisabled,
  isUnreachableWhileDragging,
  toggleColumnCollapsed,
  hasInitialStage,
  isClient,
  visibleCardFields,
}: {
  density: 'compact' | 'regular';
  provided: DroppableProvided;
  snapshot: DroppableStateSnapshot;
  col: {
    id: string;
    label: string;
    collapsedByDefault: boolean;
    tickets: Ticket[];
  };
  dropDisabled: boolean;
  isUnreachableWhileDragging: boolean;
  toggleColumnCollapsed: (columnId: string, collapsed: boolean) => void;
  hasInitialStage: boolean;
  isClient: boolean;
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  const canMove = Boolean(useKanbanMove()) && !isClient;

  return (
    <div
      ref={provided.innerRef}
      {...provided.droppableProps}
      data-testid="kanban-column"
      data-column-id={col.id}
      data-density={density}
      data-restricted-stage={
        isUnreachableWhileDragging && !isClient && col.id !== NO_STAGE_COLUMN_ID
          ? 'true'
          : undefined
      }
      className={cn(
        KANBAN_COLUMN_CLASS,
        'flex-col gap-3 rounded-lg border p-4 min-h-[500px] transition-colors',
        snapshot.isDraggingOver && !dropDisabled
          ? 'border-brand-500 bg-brand-100/30 ring-1 ring-brand-200'
          : 'border-gray-200 bg-gray-80',
        isUnreachableWhileDragging && 'opacity-50',
      )}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => toggleColumnCollapsed(col.id, false)}
          className={collapseButtonClass}
          title="Recolher coluna"
          aria-label={`Recolher coluna ${col.label}`}
          data-testid={`collapse-column-${col.id}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <h3
          tabIndex={-1}
          className="ez-focus flex-1 text-sm font-semibold text-gray-900"
        >
          {col.label}
        </h3>
        <EzTag
          label={String(col.tickets.length)}
          variant="gray"
          className="!px-2 !py-0.5"
        />
      </div>

      <div className="flex flex-1 flex-col gap-3">
        {col.tickets.map((ticket, index) => {
          // Unstaged tickets ("Sem estágio") ARE draggable when the mesa has an
          // initial stage: the backend allows moving a stageless ticket there
          // (TicketsService.changeStage), so getAllowedStageIds mirrors that.
          const isDraggable = col.id !== NO_STAGE_COLUMN_ID || hasInitialStage;
          return (
            <Draggable
              key={ticket.id}
              draggableId={ticket.id}
              index={index}
              isDragDisabled={!canMove || !isDraggable}
            >
              {(dragProvided, dragSnapshot) => (
                <div
                  ref={dragProvided.innerRef}
                  {...dragProvided.draggableProps}
                  {...dragProvided.dragHandleProps}
                  className={`${dragSnapshot.isDragging ? 'opacity-70 rotate-2 scale-105' : ''} transition-transform`}
                  style={dragProvided.draggableProps.style}
                >
                  <TicketKanbanCard
                    ticket={ticket}
                    visibleFields={visibleCardFields}
                  />
                </div>
              )}
            </Draggable>
          );
        })}
        {provided.placeholder}
      </div>
      {!isClient && <TicketKanbanNewTicketButton />}
    </div>
  );
}
