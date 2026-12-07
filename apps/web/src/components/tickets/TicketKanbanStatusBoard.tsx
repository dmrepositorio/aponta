// Quadro agrupado por status: todas as mesas, ou Status escolhido em Configurações (issue 668).
import type { ReactNode } from 'react';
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
  toolbar,
  onDragStart,
  onDragEnd,
  draggableBoardClass,
  collapsedIds,
  grouped,
  isClient,
  toggleColumnCollapsed,
  visibleCardFields,
}: {
  toolbar: ReactNode;
  onDragStart: (start: DragStart) => void;
  onDragEnd: (result: DropResult) => void;
  draggableBoardClass: string;
  collapsedIds: TicketStatus[];
  grouped: Record<TicketStatus, Ticket[]>;
  isClient: boolean;
  toggleColumnCollapsed: (columnId: string, collapsed: boolean) => void;
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  return (
    <div className="space-y-3">
      {toolbar}
      <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div
          data-testid="kanban-board"
          className={draggableBoardClass}
          style={boardStyle(collapsedIds)}
        >
          {statusColumns.map((col) => {
            const isCollapsed = collapsedIds.includes(col);
            return (
              <Droppable
                key={col}
                droppableId={col}
                isDropDisabled={isClient || isCollapsed} // Clientes não podem mudar status arrastando (geralmente nem vêem o Kanban, mas só pra garantir)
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
    </div>
  );
}
