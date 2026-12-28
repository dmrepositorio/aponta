// Quadro agrupado por estágio da mesa, com arrastar entre estágios permitidos (issue 668).
import {
  DragDropContext,
  Droppable,
  type DragStart,
  type DropResult,
} from '@hello-pangea/dnd';
import type { Ticket } from '../../hooks/useTickets';
import type { DeskStage } from '../MesaStagesEditor';
import { EzAlert } from '../ds';
import {
  NO_STAGE_COLUMN_ID,
  boardStyle,
  stripRight,
} from './ticketKanbanCommon';
import { TicketKanbanCollapsedColumn } from './TicketKanbanCollapsedColumn';
import type { TicketKanbanCardVisibleFields } from './TicketKanbanCard';
import { TicketKanbanStageColumn } from './TicketKanbanStageColumn';

export function TicketKanbanStageBoard({
  dropError,
  setDropError,
  stages,
  onDragStart,
  onDragEnd,
  draggableBoardClass,
  collapsedIds,
  stageColumns,
  draggingAllowedColumnIds,
  isClient,
  hasInitialStage,
  toggleColumnCollapsed,
  visibleCardFields,
}: {
  dropError: string | null;
  setDropError: (message: string | null) => void;
  stages: DeskStage[];
  onDragStart: (start: DragStart) => void;
  onDragEnd: (result: DropResult) => void;
  draggableBoardClass: string;
  collapsedIds: string[];
  stageColumns: {
    id: string;
    label: string;
    collapsedByDefault: boolean;
    tickets: Ticket[];
  }[];
  draggingAllowedColumnIds: Set<string> | null;
  isClient: boolean;
  hasInitialStage: boolean;
  toggleColumnCollapsed: (columnId: string, collapsed: boolean) => void;
  visibleCardFields: TicketKanbanCardVisibleFields;
}) {
  return (
    <>
      {dropError && (
        <EzAlert variant="error" onClose={() => setDropError(null)}>
          {dropError}
        </EzAlert>
      )}
      {stages.length === 0 && (
        <EzAlert variant="info">
          Esta mesa ainda não possui estágios configurados.
        </EzAlert>
      )}
      <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div
          data-testid="kanban-board"
          className={draggableBoardClass}
          style={boardStyle(collapsedIds)}
        >
          {stageColumns.map((col) => {
            const isCollapsed = collapsedIds.includes(col.id);
            const isUnreachableWhileDragging =
              draggingAllowedColumnIds !== null &&
              !draggingAllowedColumnIds.has(col.id);
            // A coluna sem transição permitida aceita soltar de propósito: desligada, a biblioteca
            // não informa o destino e o cartão voltava sem explicação (issue 928). Quem recusa e
            // avisa é o onDragEnd do TicketKanban.
            const dropDisabled =
              isClient || col.id === NO_STAGE_COLUMN_ID || isCollapsed;

            return (
              <Droppable
                key={col.id}
                droppableId={col.id}
                isDropDisabled={dropDisabled}
              >
                {(provided, snapshot) =>
                  isCollapsed ? (
                    <TicketKanbanCollapsedColumn
                      label={col.label}
                      count={col.tickets.length}
                      right={stripRight(collapsedIds, col.id)}
                      onExpand={() => toggleColumnCollapsed(col.id, true)}
                      droppableRef={provided.innerRef}
                      droppableProps={provided.droppableProps}
                      placeholder={provided.placeholder}
                    />
                  ) : (
                    <TicketKanbanStageColumn
                      provided={provided}
                      snapshot={snapshot}
                      col={col}
                      dropDisabled={dropDisabled}
                      isUnreachableWhileDragging={isUnreachableWhileDragging}
                      toggleColumnCollapsed={toggleColumnCollapsed}
                      hasInitialStage={hasInitialStage}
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
    </>
  );
}
