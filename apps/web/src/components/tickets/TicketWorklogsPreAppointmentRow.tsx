// Linha de um pré-apontamento: atendente, data, início, fim e as ações (issue 674).
import { CheckCircle2, Pause, Play, Trash2, User } from 'lucide-react';
import type { PreAppointment } from '../../hooks/usePreAppointments';
import { brasiliaDatePtBr } from '../../lib/brasiliaTime';
import {
  LOCK_TEXT,
  type WorklogAuthUser,
  type WorklogTimerControls,
} from './ticketWorklogsFormat';

export type PreAppointmentRowActions = Pick<
  WorklogTimerControls,
  'timerPaused' | 'handleResumeTimer' | 'handlePauseTimer' | 'handleCancelTimer'
> & {
  timerInHeader?: boolean;
  running: PreAppointment | null | undefined;
  handleOpenFromPre: (item: PreAppointment) => void;
  user: WorklogAuthUser;
};

export function TicketWorklogsPreAppointmentRow({
  item,
  running,
  timerInHeader,
  timerPaused,
  handleResumeTimer,
  handlePauseTimer,
  handleOpenFromPre,
  handleCancelTimer,
  user,
}: PreAppointmentRowActions & { item: PreAppointment }) {
  const isRunning = running?.id === item.id;
  const attendant =
    item.author?.name ||
    item.author?.email?.split('@')[0] ||
    user?.email?.split('@')[0] ||
    'Técnico';
  const day = brasiliaDatePtBr(new Date(item.beginning));
  const reference = `${attendant}, ${day}, ${item.initTime}`;
  return (
    <tr data-testid="worklog-pre-appointment-row">
      <td className="py-1.5 px-2">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
            <User className="w-3 h-3" />
          </div>
          <span
            data-testid="worklog-pre-attendant"
            className="font-medium text-gray-900"
          >
            {attendant}
          </span>
        </div>
      </td>
      <td className="py-1.5 px-2 text-gray-700" data-testid="worklog-pre-date">
        {day}
      </td>
      <td
        className="py-1.5 px-2 font-mono text-gray-800"
        data-testid="worklog-pre-start"
      >
        <span aria-hidden="true" className="worklog-caption">
          Início
        </span>
        {item.initTime}
      </td>
      <td
        className="py-1.5 px-2 font-mono text-gray-800"
        data-testid="worklog-pre-end"
      >
        <span aria-hidden="true" className="worklog-caption">
          Fim
        </span>
        {item.endTime || '--'}
        {item.lockedReason && (
          <span
            data-testid="worklog-pre-locked"
            className="ml-2 font-sans text-[11px] text-yellow-700"
          >
            {LOCK_TEXT[item.lockedReason]}
          </span>
        )}
      </td>
      <td className="py-1.5 px-2 text-right">
        <div className="inline-flex items-center gap-2">
          {isRunning &&
            !timerInHeader &&
            (timerPaused ? (
              <button
                type="button"
                data-testid="worklog-pre-resume-btn"
                onClick={handleResumeTimer}
                className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-green-800 hover:bg-green-100 rounded cursor-pointer"
                title="Retomar"
                aria-label={`Retomar · ${reference}`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="worklog-pre-pause-btn"
                onClick={handlePauseTimer}
                className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-yellow-800 hover:bg-yellow-100 rounded cursor-pointer"
                title="Pausar"
                aria-label={`Pausar · ${reference}`}
              >
                <Pause className="w-3.5 h-3.5 fill-current" />
              </button>
            ))}
          {item.ending && (
            <button
              type="button"
              data-testid="worklog-pre-convert-btn"
              onClick={() => handleOpenFromPre(item)}
              className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-brand-700 hover:bg-brand-50 rounded cursor-pointer"
              title="Abrir apontamento com estes horários"
              aria-label={`Abrir apontamento com estes horários · ${reference}`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
          {!item.lockedReason && !(timerInHeader && isRunning) && (
            <button
              type="button"
              data-testid="worklog-pre-delete-btn"
              onClick={() => void handleCancelTimer(item.id)}
              className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-gray-600 hover:text-red-600 hover:bg-red-100 rounded cursor-pointer"
              title="Remover pré-apontamento"
              aria-label={`Remover pré-apontamento · ${reference}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
