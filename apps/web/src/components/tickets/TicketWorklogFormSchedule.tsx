// Linha 1 do formulário de apontamento: dia, horário (com os atalhos de duração) e atendimento (issue 674).
import type { AttendanceType } from '../../hooks/useWorklogs';
import { EzComboBox, EzDateInput, EzTypedTimeInput } from '../ds';
import { formatWorklogMinutes } from './ticketWorklogsFormat';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormSchedule({
  day,
  setDay,
  lockedToTimer,
  startTimeOfDay,
  setStartTimeOfDay,
  endTimeOfDay,
  setEndTimeOfDay,
  attendanceType,
  setAttendanceType,
  computedMinutes,
  handleSetDuration,
  handleExtendEnd,
}: Pick<
  WorklogFormFields,
  | 'day'
  | 'setDay'
  | 'lockedToTimer'
  | 'startTimeOfDay'
  | 'setStartTimeOfDay'
  | 'endTimeOfDay'
  | 'setEndTimeOfDay'
  | 'attendanceType'
  | 'setAttendanceType'
> & {
  computedMinutes: number;
  handleSetDuration: (durationMinutes: number) => void;
  handleExtendEnd: (addedMinutes: number) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      <EzDateInput
        id="worklog-day"
        label="Dia"
        required
        data-testid="worklog-day-input"
        value={day}
        onChange={(e) => setDay(e.target.value)}
        readOnly={lockedToTimer}
      />

      {/* Horário (início - fim) + chips */}
      <div className="flex flex-col w-full gap-1.5">
        <span className="text-[14px] font-medium leading-none mb-0.5 text-gray-900 select-none">
          Horário <span className="ml-1 text-red-600">*</span>
        </span>
        <div className="flex items-center gap-1.5">
          <EzTypedTimeInput
            data-testid="worklog-start-time-input"
            value={startTimeOfDay}
            onTimeChange={setStartTimeOfDay}
            readOnly={lockedToTimer}
            required
            aria-label="Horário de início"
          />
          <span className="text-gray-400 shrink-0">–</span>
          <EzTypedTimeInput
            data-testid="worklog-end-time-input"
            value={endTimeOfDay}
            onTimeChange={setEndTimeOfDay}
            readOnly={lockedToTimer}
            required
            aria-label="Horário de término"
          />
        </div>
        <div className="flex items-center gap-1 pt-1">
          <span
            className="text-[11px] text-gray-500 font-mono shrink-0"
            data-testid="worklog-computed-duration"
          >
            {computedMinutes > 0 ? formatWorklogMinutes(computedMinutes) : '—'}
          </span>
          <button
            type="button"
            onClick={() => handleSetDuration(30)}
            disabled={lockedToTimer || !startTimeOfDay}
            className="px-1.5 py-0.5 text-[10px] bg-white border border-gray-300 hover:bg-gray-100 rounded text-gray-700 font-medium cursor-pointer"
          >
            30m
          </button>
          <button
            type="button"
            onClick={() => handleSetDuration(60)}
            disabled={lockedToTimer || !startTimeOfDay}
            className="px-1.5 py-0.5 text-[10px] bg-white border border-gray-300 hover:bg-gray-100 rounded text-gray-700 font-medium cursor-pointer"
          >
            1h
          </button>
          <button
            type="button"
            onClick={() => handleExtendEnd(15)}
            disabled={lockedToTimer || !endTimeOfDay}
            className="px-1.5 py-0.5 text-[10px] bg-brand-50 border border-brand-200 hover:bg-brand-100 rounded text-brand-700 font-medium ml-auto cursor-pointer"
          >
            +15m
          </button>
        </div>
      </div>

      <EzComboBox
        id="worklog-attendance-type"
        data-testid="worklog-attendance-type-select"
        label="Atendimento"
        required
        value={attendanceType}
        onChange={(e) => setAttendanceType(e.target.value as AttendanceType)}
      >
        <option value="REMOTE">Remoto</option>
        <option value="ON_SITE">Presencial</option>
      </EzComboBox>
    </div>
  );
}
