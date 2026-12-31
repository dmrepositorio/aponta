import { useKanbanMove } from './TicketKanbanMove';
// Quadro agrupado por estágio da mesa, com arrastar entre estágios permitidos (issue 668).
import { useEffect, useRef } from 'react';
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
  RESTRICTED_STAGE_MESSAGE,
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
  columnDensity,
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
  columnDensity: (id: string, count: number) => 'compact' | 'regular';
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
  const canMove = Boolean(useKanbanMove()) && !isClient;

  const board = useRef<HTMLDivElement>(null);
  const releasedOnRestrictedStage = useRef(false);

  // O DnD devolve destination nulo tanto fora do quadro quanto em coluna
  // desabilitada. Registre a soltura antes que o cartão volte à origem.
  useEffect(() => {
    if (!draggingAllowedColumnIds) return;
    function captureRelease(event: MouseEvent | TouchEvent) {
      const point = 'changedTouches' in event ? event.changedTouches[0] : event;
      if (!point) return;
      const restricted = document
        .elementFromPoint(point.clientX, point.clientY)
        ?.closest('[data-restricted-stage]');
      releasedOnRestrictedStage.current = Boolean(
        restricted && board.current?.contains(restricted),
      );
    }
    window.addEventListener('mouseup', captureRelease, true);
    window.addEventListener('touchend', captureRelease, true);
    return () => {
      window.removeEventListener('mouseup', captureRelease, true);
      window.removeEventListener('touchend', captureRelease, true);
    };
  }, [draggingAllowedColumnIds]);

  function startStageDrag(start: DragStart) {
    releasedOnRestrictedStage.current = false;
    setDropError(null);
    onDragStart(start);
  }

  function finishStageDrag(result: DropResult) {
    if (
      result.reason === 'DROP' &&
      result.mode === 'FLUID' &&
      !result.destination &&
      releasedOnRestrictedStage.current
    ) {
      setDropError(RESTRICTED_STAGE_MESSAGE);
    }
    onDragEnd(result);
  }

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
      <DragDropContext onDragStart={startStageDrag} onDragEnd={finishStageDrag}>
        <div
          ref={board}
          data-testid="kanban-board"
          className={draggableBoardClass}
          style={boardStyle(
            stageColumns
              .filter((col) => collapsedIds.includes(col.id))
              .map((col) => col.id),
          )}
        >
          {stageColumns.map((col) => {
            const isCollapsed = collapsedIds.includes(col.id);
            const isUnreachableWhileDragging =
              draggingAllowedColumnIds !== null &&
              !draggingAllowedColumnIds.has(col.id);
            const dropDisabled =
              !canMove ||
              col.id === NO_STAGE_COLUMN_ID ||
              isUnreachableWhileDragging ||
              isCollapsed;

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
                      density={columnDensity(col.id, col.tickets.length)}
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
