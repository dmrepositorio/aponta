import { useKanbanMove } from './TicketKanbanMove';
// Quadro agrupado por status: todas as mesas, ou Status escolhido em Configurações (issue 668).
import {
  DragDropContext,
  Droppable,
  type DragStart,
  type DropResult,
} from '@hello-pangea/dnd';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import { statusLabels } from './TicketCard';
import { boardStyle, statusColumns, stripRight } from './ticketKanbanCommon';
import { TicketKanbanCollapsedColumn } from './TicketKanbanCollapsedColumn';
import type { TicketKanbanCardVisibleFields } from './TicketKanbanCard';
import { TicketKanbanStatusColumn } from './TicketKanbanStatusColumn';

export function TicketKanbanStatusBoard({
  onDragStart,
  onDragEnd,
  draggableBoardClass,
  columnDensity,
  collapsedIds,
  grouped,
  visibleStatuses = statusColumns,
  isClient,
  toggleColumnCollapsed,
  visibleCardFields,
}: {
  onDragStart: (start: DragStart) => void;
  onDragEnd: (result: DropResult) => void;
  draggableBoardClass: string;
  columnDensity: (id: string, count: number) => 'compact' | 'regular';
  collapsedIds: TicketStatus[];
  visibleStatuses?: TicketStatus[];
  grouped: Record<TicketStatus, Ticket[]>;
  isClient: boolean;
  toggleColumnCollapsed: (columnId: string, collapsed: boolean) => void;
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  const canMove = Boolean(useKanbanMove()) && !isClient;

  return (
    <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div
        data-testid="kanban-board"
        className={draggableBoardClass}
        style={boardStyle(
          visibleStatuses.filter((id) => collapsedIds.includes(id)),
        )}
      >
        {visibleStatuses.map((col) => {
          const isCollapsed = collapsedIds.includes(col);
          return (
            <Droppable
              key={col}
              droppableId={col}
              isDropDisabled={!canMove || isCollapsed} // Clientes não podem mudar status arrastando (geralmente nem vêem o Kanban, mas só pra garantir)
            >
              {(provided, snapshot) =>
                isCollapsed ? (
                  <TicketKanbanCollapsedColumn
                    label={statusLabels[col]}
                    count={grouped[col].length}
                    right={stripRight(collapsedIds, col)}
                    onExpand={() => toggleColumnCollapsed(col, true)}
                    droppableRef={provided.innerRef}
                    droppableProps={provided.droppableProps}
                    placeholder={provided.placeholder}
                  />
                ) : (
                  <TicketKanbanStatusColumn
                    density={columnDensity(col, grouped[col].length)}
                    provided={provided}
                    snapshot={snapshot}
                    col={col}
                    grouped={grouped}
                    toggleColumnCollapsed={toggleColumnCollapsed}
                    isClient={isClient}
                    visibleCardFields={visibleCardFields}
                  />
                )
              }
            </Droppable>
          );
        })}
      </div>
    </DragDropContext>
  );
}
