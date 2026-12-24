import { useState } from 'react';
import { PlayCircle, Square } from 'lucide-react';
import type { ActivityTimer } from '../../hooks/useActivityTimer';
import type { Ticket } from '../../hooks/useTickets';
import { EzButton } from '../ds';
import { formatTimerSeconds } from '../tickets/TicketWorklogs';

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
  const [saving, setSaving] = useState(false);
  async function toggleTimer() {
    if (!timer || saving) return;
    setSaving(true);
    onTimerError('');
    try {
      if (timer.timerActive) await timer.handleStopTimer();
      else await timer.handleStartTimer();
    } catch (error) {
      if (timer.timerActive)
        onTimerError('Não foi possível parar o cronômetro. Tente novamente.');
      else {
        onTimerError(
          error instanceof Error
            ? error.message
            : 'Não foi possível iniciar o cronômetro.',
        );
        onChooseContract();
      }
    } finally {
      setSaving(false);
    }
  }
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-6 py-4">
      <div className="min-w-0 flex-[1_1_17rem] space-y-1 [overflow-wrap:anywhere]">
        <span className="font-mono text-xs text-gray-600">
          {ticket.protocol}
        </span>
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">
          {ticket.title}
        </h1>
      </div>
      {(timer || onDelete) && (
        <div className="flex max-w-full flex-wrap items-center gap-3">
          {timer && (
            <div
              data-testid="ticket-header-timer"
              className="flex flex-wrap items-center gap-2"
            >
              {timer.timerActive && (
                <span
                  className="font-mono text-[13px] font-semibold text-gray-700"
                  data-testid="ticket-header-timer-display"
                >
                  {formatTimerSeconds(timer.timerSeconds)}
                </span>
              )}
              {timer.timerActive ? (
                <EzButton
                  type="button"
                  variant="danger"
                  leftIcon={Square}
                  label="Parar"
                  aria-label="Parar pré-apontamento"
                  title="Parar pré-apontamento"
                  data-testid="ticket-header-stop-btn"
                  onClick={toggleTimer}
                  loading={saving}
                />
              ) : (
                <EzButton
                  type="button"
                  leftIcon={PlayCircle}
                  label="Iniciar apontamento"
                  title="Inicia um pré-apontamento: o horário de início fica salvo e o fim é preenchido ao parar"
                  data-testid="ticket-header-play-btn"
                  onClick={toggleTimer}
                  loading={saving}
                />
              )}
            </div>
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
