// Cronômetro da atividade: iniciar, pausar, retomar, parar e descartar (issue 674).
import { Clock, Pause, Play, Square, X } from 'lucide-react';
import {
  formatTimerSeconds,
  type WorklogTimerControls,
} from './ticketWorklogsFormat';

export function TicketWorklogsTimerControls({
  timerSeconds,
  timerActive,
  timerPaused,
  handleStartTimer,
  handleResumeTimer,
  handlePauseTimer,
  handleStopTimer,
  handleCancelTimer,
  contractId,
  setFormError,
  setIsModalOpen,
}: WorklogTimerControls & {
  contractId: string;
  setFormError: (message: string | null) => void;
  setIsModalOpen: (open: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 bg-gray-80 border border-gray-200 px-2.5 py-1 rounded-[6px] text-[13px]">
      <Clock className="w-3.5 h-3.5 text-gray-500" />
      <span
        className="font-mono font-bold text-gray-800 min-w-[62px]"
        data-testid="worklog-timer-display"
      >
        {formatTimerSeconds(timerSeconds)}
      </span>
      {!timerActive ? (
        <button
          type="button"
          data-testid="worklog-timer-start-btn"
          onClick={() => {
            void handleStartTimer(contractId || undefined).catch(
              (error: Error) => {
                setFormError(error.message);
                setIsModalOpen(true);
              },
            );
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-green-700 bg-green-100 hover:bg-green-200 border border-green-300 rounded cursor-pointer"
          title="Iniciar cronômetro desta atividade"
        >
          <Play className="w-3 h-3 fill-current" />
          Iniciar
        </button>
      ) : (
        <div className="flex items-center gap-1">
          {timerPaused ? (
            <button
              type="button"
              data-testid="worklog-timer-resume-btn"
              onClick={handleResumeTimer}
              className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-green-700 bg-green-100 hover:bg-green-200 border border-green-300 rounded cursor-pointer"
              title="Retomar cronômetro"
            >
              <Play className="w-3 h-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="worklog-timer-pause-btn"
              onClick={handlePauseTimer}
              className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-yellow-700 bg-yellow-100 hover:bg-yellow-200 border border-yellow-300 rounded cursor-pointer"
              title="Pausar cronômetro"
            >
              <Pause className="w-3 h-3 fill-current" />
            </button>
          )}
          <button
            type="button"
            data-testid="worklog-timer-stop-btn"
            onClick={handleStopTimer}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-300 rounded cursor-pointer"
            title="Parar cronômetro e registrar o fim do pré-apontamento"
          >
            <Square className="w-3 h-3 fill-current" />
            Parar
          </button>
          <button
            type="button"
            data-testid="worklog-timer-cancel-btn"
            onClick={() => void handleCancelTimer()}
            className="p-0.5 text-gray-400 hover:text-red-600 rounded cursor-pointer"
            title="Descartar cronômetro"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
