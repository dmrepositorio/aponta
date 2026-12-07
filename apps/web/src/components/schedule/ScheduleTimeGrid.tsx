// Grade de horas da Agenda (Semana e Dia): cabeçalho dos dias, horas e as colunas (issue 672). Os dois
// `div` de fora (rolagem e a ref da rolagem) continuam na página.
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { Appointment } from '../../hooks/useAppointments';
import {
  HOURS,
  formatDateKey,
  type PositionedAppointment,
} from './scheduleCommon';
import { ScheduleDayColumn } from './ScheduleDayColumn';

export function ScheduleTimeGrid({
  visibleDays,
  now,
  todayDateStr,
  appointmentsByDay,
  canCreate,
  tabStopSlot,
  slotRefs,
  setActiveSlot,
  handleSlotKeyDown,
  handleOpenCreate,
  currentTimeTop,
  handleOpenDetail,
}: {
  visibleDays: Date[];
  now: Date;
  todayDateStr: string;
  appointmentsByDay: Record<string, PositionedAppointment[]>;
  canCreate: boolean;
  tabStopSlot: { dateStr: string; hour: number };
  slotRefs: RefObject<Map<string, HTMLButtonElement>>;
  setActiveSlot: Dispatch<
    SetStateAction<{ dateStr: string; hour: number } | null>
  >;
  handleSlotKeyDown: (
    e: React.KeyboardEvent,
    dateStr: string,
    hour: number,
  ) => void;
  handleOpenCreate: (dateStr?: string, hour?: number) => void;
  currentTimeTop: number;
  handleOpenDetail: (app: Appointment) => void;
}) {
  return (
    <>
      {/* Day Header Row: Time gutter header + day columns (sticky so it scrolls in lockstep with the body, keeping columns aligned) */}
      <div
        className="sticky top-0 z-20 grid border-b border-gray-200 bg-gray-50/70 text-center font-medium text-xs"
        style={{
          gridTemplateColumns: `56px repeat(${visibleDays.length}, 1fr)`,
        }}
      >
        {/* Empty top-left time cell */}
        <div className="border-r border-gray-200 h-10" />

        {/* Day columns: DOM, SEG, TER, QUA, QUI, SEX, SÁB (or a single day in "Dia") */}
        {visibleDays.map((day) => {
          const dateStr = formatDateKey(day);
          const isToday = dateStr === todayDateStr;
          const dayName = day
            .toLocaleDateString('pt-BR', { weekday: 'short' })
            .toUpperCase();
          const dayNum = String(day.getDate()).padStart(2, '0');
          const monthNum = String(day.getMonth() + 1).padStart(2, '0');

          return (
            <div
              key={dateStr}
              className={`h-10 flex items-center justify-center gap-1 border-r border-gray-200 last:border-r-0 ${
                isToday
                  ? 'bg-brand-50 text-brand-800 font-bold'
                  : 'text-gray-700'
              }`}
            >
              <span className="uppercase text-[11px] font-bold">
                {dayName}.
              </span>
              <span className="text-[11px]">
                {dayNum}/{monthNum}
              </span>
            </div>
          );
        })}
      </div>

      {/* Grid Body: Time slots + Event columns */}
      <div
        className="grid relative"
        style={{
          gridTemplateColumns: `56px repeat(${visibleDays.length}, 1fr)`,
        }}
      >
        {/* Left Time Gutter Column */}
        <div className="border-r border-gray-200 text-right pr-2 py-1 select-none text-[11px] text-gray-500 font-medium">
          {HOURS.map((hour) => {
            const isCurrentHour =
              now.getHours() === hour &&
              visibleDays.some((d) => formatDateKey(d) === todayDateStr);

            return (
              <div
                key={hour}
                className="h-[56px] border-b border-gray-100/60 relative flex items-start justify-end pt-1"
              >
                {isCurrentHour && (
                  <span
                    className="text-petroleum-600 font-bold mr-1 text-[10px]"
                    aria-hidden="true"
                  >
                    ▶
                  </span>
                )}
                <span
                  className={
                    isCurrentHour ? 'text-petroleum-700 font-bold' : ''
                  }
                >
                  {String(hour).padStart(2, '0')}
                </span>
              </div>
            );
          })}
        </div>

        {/* Day Event Columns */}
        {visibleDays.map((day) => (
          <ScheduleDayColumn
            key={formatDateKey(day)}
            day={day}
            todayDateStr={todayDateStr}
            appointmentsByDay={appointmentsByDay}
            canCreate={canCreate}
            tabStopSlot={tabStopSlot}
            slotRefs={slotRefs}
            setActiveSlot={setActiveSlot}
            handleSlotKeyDown={handleSlotKeyDown}
            handleOpenCreate={handleOpenCreate}
            currentTimeTop={currentTimeTop}
            handleOpenDetail={handleOpenDetail}
          />
        ))}
      </div>
    </>
  );
}
