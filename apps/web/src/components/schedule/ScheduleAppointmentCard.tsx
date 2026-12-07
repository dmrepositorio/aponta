// Cartão de compromisso posicionado na grade da Agenda (issue 672).
import { Building, User as UserIcon } from 'lucide-react';
import type { Appointment } from '../../hooks/useAppointments';
import { TYPE_BG, TYPE_LABELS } from './scheduleCommon';

export function ScheduleAppointmentCard({
  app,
  top,
  height,
  colIndex,
  totalCols,
  handleOpenDetail,
}: {
  app: Appointment;
  top: number;
  height: number;
  colIndex: number;
  totalCols: number;
  handleOpenDetail: (app: Appointment) => void;
}) {
  const leftPct = (colIndex / totalCols) * 100;
  const widthPct = 100 / totalCols;

  const startHM = new Date(app.startTime).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const endHM = new Date(app.endTime).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${app.ticket?.protocol ? `#${app.ticket.protocol} - ` : ''}${app.title}, ${startHM} às ${endHM}`}
      onClick={(e) => {
        e.stopPropagation();
        handleOpenDetail(app);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpenDetail(app);
        }
      }}
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `${leftPct}%`,
        width: `calc(${widthPct}% - 4px)`,
      }}
      className={`absolute mx-0.5 rounded-[6px] p-2 text-white ${TYPE_BG[app.type]} shadow-xs cursor-pointer hover:brightness-105 transition-all overflow-hidden flex flex-col z-10 ez-focus`}
    >
      {/* Time Pill Badge & Type */}
      <div className="flex items-center justify-between gap-1">
        <span className="inline-block bg-black/25 text-white text-xs font-semibold px-1.5 py-0.5 rounded leading-none">
          {startHM} - {endHM}
        </span>
        <span className="text-xs text-white font-medium">
          {TYPE_LABELS[app.type]}
        </span>
      </div>

      {/* Title in bold uppercase */}
      <div className="text-white font-bold text-xs leading-tight line-clamp-2 mt-1 uppercase">
        {app.ticket?.protocol
          ? `#${app.ticket.protocol} - ${app.title}`
          : app.title}
      </div>

      {/* Attendant & Organization metadata */}
      {app.user && (
        <div className="flex items-center gap-1 text-xs text-white truncate mt-1">
          <UserIcon className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{app.user.name}</span>
        </div>
      )}
      {app.organization && (
        <div className="flex items-center gap-1 text-xs text-white truncate">
          <Building className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{app.organization.name}</span>
        </div>
      )}
    </div>
  );
}
