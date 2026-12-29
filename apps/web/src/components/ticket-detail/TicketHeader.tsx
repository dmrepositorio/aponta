import { TicketHeaderTimer } from './TicketHeaderTimer';
import type { ActivityTimer } from '../../hooks/useActivityTimer';
import type { Ticket } from '../../hooks/useTickets';
import { EzButton } from '../ds';

interface TicketHeaderProps {
  ticket: Ticket;
  timer?: ActivityTimer;
  onDelete?: () => void;
  onTimerError: (message: string) => void;
  onChooseContract: () => void;
}

export function TicketHeader({
  ticket,
  timer,
  onDelete,
  onTimerError,
  onChooseContract,
}: TicketHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-3 py-3 sm:px-6 sm:py-4">
      <div className="min-w-0 flex-[1_1_8rem] sm:flex-[1_1_17rem] space-y-1 [overflow-wrap:anywhere]">
        <span className="font-mono text-xs text-gray-600">
          {ticket.protocol}
        </span>
        <h1 className="text-lg leading-snug font-bold text-gray-900 sm:text-2xl">
          {ticket.title}
        </h1>
      </div>
      {(timer || onDelete) && (
        <div className="flex max-w-full flex-wrap items-center gap-2 sm:gap-3">
          {timer && (
            <TicketHeaderTimer
              timer={timer}
              onTimerError={onTimerError}
              onChooseContract={onChooseContract}
            />
          )}
          {onDelete && (
            <EzButton
              type="button"
              variant="secondary"
              size="small"
              label="Excluir ticket"
              onClick={onDelete}
            />
          )}
        </div>
      )}
    </header>
  );
}
