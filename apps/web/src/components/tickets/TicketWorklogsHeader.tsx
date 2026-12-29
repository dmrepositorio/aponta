// Cabeçalho do painel de apontamentos: título, cronômetro, totais e "+ Apontamento" (issue 674).
import { Clock, Plus } from 'lucide-react';
import type { PreAppointment } from '../../hooks/usePreAppointments';
import type { Worklog } from '../../hooks/useWorklogs';
import { EzButton } from '../ds';
import {
  formatWorklogMinutes,
  type WorklogTimerControls,
} from './ticketWorklogsFormat';
import { TicketWorklogsTimerControls } from './TicketWorklogsTimerControls';

export function TicketWorklogsHeader({
  timerInHeader,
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
  worklogs,
  totalMinutes,
  billableMinutes,
  nonBillableMinutes,
  running,
  applyPreToForm,
}: WorklogTimerControls & {
  timerInHeader?: boolean;
  contractId: string;
  setFormError: (message: string | null) => void;
  setIsModalOpen: (open: boolean) => void;
  worklogs: Worklog[];
  totalMinutes?: number;
  billableMinutes: number;
  nonBillableMinutes: number;
  running: PreAppointment | null | undefined;
  applyPreToForm: (item?: PreAppointment) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
      <div className="flex items-center gap-2">
        <Clock className="hidden sm:block w-5 h-5 text-brand-600" />
        <h2 className="text-[16px] font-semibold text-gray-900">
          Registro de horas
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Activity Timer Controls */}
        {!timerInHeader && (
          <TicketWorklogsTimerControls
            timerSeconds={timerSeconds}
            timerActive={timerActive}
            timerPaused={timerPaused}
            handleStartTimer={handleStartTimer}
            handleResumeTimer={handleResumeTimer}
            handlePauseTimer={handlePauseTimer}
            handleStopTimer={handleStopTimer}
            handleCancelTimer={handleCancelTimer}
            contractId={contractId}
            setFormError={setFormError}
            setIsModalOpen={setIsModalOpen}
          />
        )}

        {worklogs.length > 0 && (
          <div className="hidden sm:flex items-center gap-2 text-[13px]">
            {totalMinutes !== undefined && (
              <>
                <span className="font-semibold text-gray-800">Total:</span>
                <span className="font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-[4px] border border-brand-200">
                  {formatWorklogMinutes(totalMinutes)}
                </span>
                <span className="text-gray-400">|</span>
              </>
            )}
            <span className="text-gray-600">
              Faturável:{' '}
              <strong className="text-green-700">
                {formatWorklogMinutes(billableMinutes)}
              </strong>
            </span>
            {nonBillableMinutes > 0 && (
              <>
                <span className="text-gray-400">|</span>
                <span className="text-gray-600">
                  Não faturável:{' '}
                  <strong className="text-yellow-700">
                    {formatWorklogMinutes(nonBillableMinutes)}
                  </strong>
                </span>
              </>
            )}
          </div>
        )}

        <EzButton
          type="button"
          data-testid="open-worklog-modal-btn"
          size="small"
          leftIcon={Plus}
          label="Apontamento"
          onClick={() => {
            if (running) applyPreToForm();
            setIsModalOpen(true);
          }}
        />
      </div>
    </div>
  );
}
