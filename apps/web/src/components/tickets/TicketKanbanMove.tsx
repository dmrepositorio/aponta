import { createContext, useContext, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import { api } from '../../lib/api';
import type { DeskStage } from '../MesaStagesEditor';
import { EzAlert, EzModal } from '../ds';
import { getAllowedStageIds } from './ticketKanbanStageRules';
import { statusLabels } from './TicketCard';

type MoveMenu = {
  open: (ticket: Ticket) => void;
  byStage: boolean;
  stages: DeskStage[];
};
const MoveContext = createContext<MoveMenu | null>(null);
export const useKanbanMove = () => useContext(MoveContext);

// A listagem não traz as transições de status. Consultar apenas o cartão escolhido.
export async function statusOptions(ticket: Ticket): Promise<TicketStatus[]> {
  if (ticket.status === 'CLOSED') return [];
  const detail = ticket.allowedStatuses
    ? ticket
    : (await api.get<Ticket>('/tickets/' + ticket.id)).data;
  return (detail.allowedStatuses ?? []).filter(
    (status) => status !== ticket.status,
  );
}

type Props = {
  enabled: boolean;
  byStage: boolean;
  stages: DeskStage[];
  moveStage: (change: { id: string; stageId: string }) => void;
  moveStatus: (change: { id: string; status: TicketStatus }) => void;
  children: ReactNode;
};
export function TicketKanbanMove({
  enabled,
  byStage,
  stages,
  moveStage,
  moveStatus,
  children,
}: Props) {
  const [picked, setPicked] = useState<Ticket | null>(null);
  const close = () => setPicked(null);
  const ticket = enabled ? picked : null;
  const statuses = useQuery({
    queryKey: ['kanban-status-options', ticket?.id, ticket?.status],
    queryFn: () => statusOptions(ticket!),
    enabled: Boolean(ticket) && !byStage,
    retry: false,
    gcTime: 0,
  });
  const allowed =
    byStage && ticket ? getAllowedStageIds(ticket, stages) : new Set<string>();
  const options = byStage
    ? stages
        .filter((s) => allowed.has(s.id) && s.id !== ticket?.stageId)
        .map((s) => ({
          id: s.id,
          label: s.name,
          apply: (id: string) => moveStage({ id, stageId: s.id }),
        }))
    : (statuses.data ?? []).map((status) => ({
        id: status,
        label: statusLabels[status],
        apply: (id: string) => moveStatus({ id, status }),
      }));
  return (
    <MoveContext.Provider
      value={enabled ? { open: setPicked, byStage, stages } : null}
    >
      {children}
      {ticket && (
        <EzModal
          isOpen
          title={'Mover ' + ticket.protocol}
          onClose={close}
          maxWidth="sm"
        >
          <p className="mb-3 text-sm text-gray-700 [overflow-wrap:anywhere]">
            {ticket.title}
          </p>
          {!byStage && statuses.isFetching ? (
            <p role="status">Consultando destinos…</p>
          ) : !byStage && statuses.isError ? (
            <EzAlert variant="error">
              Não foi possível consultar os destinos.
            </EzAlert>
          ) : options.length === 0 ? (
            <p role="status">Nenhum destino disponível.</p>
          ) : (
            options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="ez-focus block min-h-11 w-full rounded-control px-3 text-left text-sm font-medium text-brand-700 [overflow-wrap:anywhere] hover:bg-brand-50"
                onClick={() => {
                  close();
                  option.apply(ticket.id);
                }}
              >
                {option.label}
              </button>
            ))
          )}
        </EzModal>
      )}
    </MoveContext.Provider>
  );
}
