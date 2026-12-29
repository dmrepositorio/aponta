// Linha 1 do formulário de apontamento: dia, horário (com os atalhos de duração) e atendimento (issue 674).
import { WorklogDayField } from './WorklogDayField';
import { WorklogTimeField } from './WorklogTimeField';
import type { AttendanceType } from '../../hooks/useWorklogs';
import { EzComboBox } from '../ds';
import { formatWorklogMinutes } from './ticketWorklogsFormat';
import type { WorklogFormFields } from './useWorklogFormFields';

const shortcutStyle =
  'ez-focus ez-touch-target min-h-8 px-2 text-xs font-medium tabular-nums text-brand-800 bg-brand-50 hover:bg-brand-100 rounded-control cursor-pointer disabled:opacity-50 disabled:cursor-default';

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
      <WorklogDayField value={day} onChange={setDay} readOnly={lockedToTimer} />

      {/* Horário (início - fim) + chips */}
      <div className="flex flex-col w-full gap-1.5">
        <span className="text-[14px] font-medium leading-none mb-0.5 text-gray-900 select-none">
          Horário <span className="ml-1 text-red-600">*</span>
        </span>
        <div className="flex items-center gap-1.5">
          <WorklogTimeField
            edge="start"
            value={startTimeOfDay}
            onChange={setStartTimeOfDay}
            readOnly={lockedToTimer}
          />
          <span className="text-gray-400 shrink-0">–</span>
          <WorklogTimeField
            edge="end"
            value={endTimeOfDay}
            onChange={setEndTimeOfDay}
            readOnly={lockedToTimer}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="text-xs text-gray-600 tabular-nums shrink-0 mr-auto"
            data-testid="worklog-computed-duration"
          >
            {computedMinutes > 0 ? formatWorklogMinutes(computedMinutes) : '—'}
          </span>
          <button
            type="button"
            onClick={() => handleSetDuration(30)}
            disabled={lockedToTimer || !startTimeOfDay}
            className={shortcutStyle}
          >
            30m
          </button>
          <button
            type="button"
            onClick={() => handleSetDuration(60)}
            disabled={lockedToTimer || !startTimeOfDay}
            className={shortcutStyle}
          >
            1h
          </button>
          <button
            type="button"
            onClick={() => handleExtendEnd(15)}
            disabled={lockedToTimer || !endTimeOfDay}
            className={shortcutStyle}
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
