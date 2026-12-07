// Regras de estágio do quadro, espelhando o backend, e a mensagem de erro do mover (issue 668).
import axios from 'axios';
import type { Ticket } from '../../hooks/useTickets';
import type { DeskStage } from '../MesaStagesEditor';
import { NO_STAGE_COLUMN_ID } from './ticketKanbanCommon';

/**
 * Estágios para os quais é permitido mover `ticket`, espelhando a regra que
 * `TicketsService.changeStage` aplica no backend: um ticket com estágio
 * reconhecido só pode se mover para um estágio presente em
 * `transitionToIds` do seu estágio atual (dados de `TicketStageTransition`,
 * os mesmos retornados por `GET /service-desks/:id/stages`); um ticket SEM
 * estágio reconhecido só pode ir para um estágio `isInitial` (mesma regra
 * do backend para `existing.stageId` nulo).
 */
export function getAllowedStageIds(
  ticket: Ticket,
  stages: DeskStage[],
): Set<string> {
  const currentStage = ticket.stageId
    ? stages.find((stage) => stage.id === ticket.stageId)
    : undefined;
  if (currentStage) return new Set(currentStage.transitionToIds);
  // No recognized current stage: only the mesa's initial stage(s) are valid targets.
  return new Set(
    stages.filter((stage) => stage.isInitial).map((stage) => stage.id),
  );
}

/** The column id a ticket belongs to in stage mode: its own stage id when
 * recognized on this mesa, or the `NO_STAGE_COLUMN_ID` bucket otherwise. */
export function stageColumnIdFor(ticket: Ticket, stages: DeskStage[]): string {
  const recognized =
    Boolean(ticket.stageId) &&
    stages.some((stage) => stage.id === ticket.stageId);
  return recognized ? (ticket.stageId as string) : NO_STAGE_COLUMN_ID;
}

/** Extracts a user-facing message from a failed stage-change call,
 * preferring the backend's own validation message (e.g. "Transição de
 * estágio não permitida") when present. */
export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const message = (err.response?.data as { message?: string } | undefined)
      ?.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'Não foi possível mover o chamado. Tente novamente.';
}
