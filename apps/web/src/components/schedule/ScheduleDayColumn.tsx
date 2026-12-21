// Coluna de um dia na grade da Agenda: células de hora (com o foco por setas), linha da hora atual
// e os cartões posicionados (issue 672).
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { Appointment } from '../../hooks/useAppointments';
import {
  HOURS,
  formatDateKey,
  type PositionedAppointment,
} from './scheduleCommon';
import { ScheduleAppointmentCard } from './ScheduleAppointmentCard';

export function ScheduleDayColumn({
  day,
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
  day: Date;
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
  const dateStr = formatDateKey(day);
  const isToday = dateStr === todayDateStr;
  const dayPositionedApps = appointmentsByDay[dateStr] || [];

  return (
    <div
      key={dateStr}
      className={`border-r border-gray-200 last:border-r-0 relative ${
        isToday ? 'bg-brand-50/60' : 'bg-surface'
      }`}
    >
      {/* Hour slots background rows */}
      {HOURS.map((hour) => {
        const hourLabel = `${String(hour).padStart(2, '0')}:00`;
        if (!canCreate) {
          return (
            <div key={hour} className="h-[56px] border-b border-gray-100" />
          );
        }
        const isTabStop =
          tabStopSlot.dateStr === dateStr && tabStopSlot.hour === hour;
        const slotKey = `${dateStr}|${hour}`;
        return (
          <button
            key={hour}
            type="button"
            ref={(el) => {
              if (el) slotRefs.current.set(slotKey, el);
              else slotRefs.current.delete(slotKey);
            }}
            tabIndex={isTabStop ? 0 : -1}
            onFocus={() => setActiveSlot({ dateStr, hour })}
            onKeyDown={(e) => handleSlotKeyDown(e, dateStr, hour)}
            onClick={() => handleOpenCreate(dateStr, hour)}
            className="block w-full h-[56px] border-b border-gray-100 hover:bg-brand-50/40 cursor-pointer transition-colors ez-focus-inset"
            aria-label={`Adicionar compromisso às ${hourLabel}, ${day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`}
            title={`Adicionar compromisso às ${hourLabel}`}
          />
        );
      })}

      {/* Red Current Time Line */}
      {isToday &&
        currentTimeTop >= 0 &&
        currentTimeTop <= HOURS.length * 56 && (
          <div
            className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
            style={{ top: `${currentTimeTop}px` }}
          >
            <span className="w-2 h-2 rounded-full bg-petroleum-500 -ml-1 shrink-0" />
            <div className="flex-1 border-t-2 border-petroleum-500" />
          </div>
        )}

      {/* Positioned Appointment Cards */}
      {dayPositionedApps.map(
        ({ appointment: app, top, height, colIndex, totalCols }) => {
          return (
            <ScheduleAppointmentCard
              key={app.id}
              app={app}
              top={top}
              height={height}
              colIndex={colIndex}
              totalCols={totalCols}
              handleOpenDetail={handleOpenDetail}
            />
          );
        },
      )}
    </div>
  );
}
