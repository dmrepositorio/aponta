import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { DragStart, DropResult } from '@hello-pangea/dnd';
import type { Ticket } from '../../hooks/useTickets';
import { useAuthStore } from '../../stores/authStore';
import type { DeskStage } from '../MesaStagesEditor';
import { cn } from '../ds/utils';
import { statusOptions } from './TicketKanbanMove';
import { getAllowedStageIds, stageColumnIdFor } from './ticketKanbanStageRules';
import {
  KANBAN_BOARD_CLASS,
  NO_STAGE_COLUMN_ID,
  RESTRICTED_STAGE_MESSAGE,
} from './ticketKanbanCommon';
import { useTicketKanbanMoveMutations } from './useTicketKanbanMoveMutations';

export function useKanbanDrag(
  tickets: Ticket[],
  stages: DeskStage[],
  effectiveGroupBy: string,
  canMove: boolean,
) {
  const queryClient = useQueryClient();
  const [dropError, setDropError] = useState<string | null>(null);
  // Set of column ids the currently-dragged card may be dropped on
  // (including its own origin column, so same-column reordering/no-op stays
  // enabled). `null` while nothing is being dragged.
  const [draggingAllowedColumnIds, setDraggingAllowedColumnIds] =
    useState<Set<string> | null>(null);
  // O encaixe `proximity` devolve cada passo da rolagem automática do arrastar ao ponto de
  // encaixe e o quadro não anda até a borda (medido em Chromium, DMTE-527 AC-09): sem encaixe enquanto arrasta.
  // Uma atualização da fila durante o arraste não pode mudar a largura dos
  // destinos já medidos pelo DnD. Guarde só os ids, nunca os cartões antigos.
  const [occupiedAtDragStart, setOccupiedAtDragStart] =
    useState<Set<string> | null>(null);
  const draggableBoardClass = cn(
    KANBAN_BOARD_CLASS,
    occupiedAtDragStart && 'snap-none',
  );

  const { mutateStatus, mutateStage } = useTicketKanbanMoveMutations({
    queryClient,
    setDropError,
  });

  const onDragStart = (start: DragStart) => {
    setOccupiedAtDragStart(
      new Set(
        tickets.map((ticket) =>
          effectiveGroupBy === 'stage'
            ? stageColumnIdFor(ticket, stages)
            : ticket.status,
        ),
      ),
    );
    setDropError(null);
    if (!canMove || effectiveGroupBy !== 'stage') return;
    const ticket = tickets.find((t) => t.id === start.draggableId);
    if (!ticket) return;
    const allowed = getAllowedStageIds(ticket, stages);
    allowed.add(start.source.droppableId);
    setDraggingAllowedColumnIds(allowed);
  };

  const onDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;
    setOccupiedAtDragStart(null);
    setDraggingAllowedColumnIds(null);

    if (!canMove || result.reason !== 'DROP' || !destination) return;
    if (destination.droppableId === source.droppableId) return; // Same column: no-op

    const ticket = tickets.find((t) => t.id === draggableId);
    if (!ticket) return;
    if (effectiveGroupBy === 'status') {
      const session = useAuthStore.getState().token;
      void statusOptions(ticket)
        .then((options) => {
          if (session !== useAuthStore.getState().token) return;
          const status = options.find((s) => s === destination.droppableId);
          if (status) mutateStatus({ id: draggableId, status });
          else
            setDropError(
              'Transição de status não permitida para este chamado.',
            );
        })
        .catch(() => setDropError('Não foi possível consultar os destinos.'));
      return;
    }
    if (
      effectiveGroupBy !== 'stage' ||
      destination.droppableId === NO_STAGE_COLUMN_ID
    )
      return;
    const allowed = getAllowedStageIds(ticket, stages);
    if (!allowed.has(destination.droppableId)) {
      setDropError(RESTRICTED_STAGE_MESSAGE);
      return;
    }
    setDropError(null);
    mutateStage({ id: draggableId, stageId: destination.droppableId });
  };

  return {
    dropError,
    setDropError,
    mutateStatus,
    mutateStage,
    onDragStart,
    onDragEnd,
    occupiedAtDragStart,
    draggableBoardClass,
    draggingAllowedColumnIds,
  };
}
