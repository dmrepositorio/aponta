// Formatos, rótulos e conversões de horário dos apontamentos (issue 674). O `TicketWorklogs.tsx`
// reexporta o que já era público.
import type { ActivityTimer } from '../../hooks/useActivityTimer';
import type { Ticket } from '../../hooks/useTickets';
import type {
  AttendanceType,
  ValuationType,
  Worklog,
} from '../../hooks/useWorklogs';
import {
  brasiliaDatePtBr,
  brasiliaDateString,
  brasiliaTimeString,
  storedIsoToWallClock,
} from '../../lib/brasiliaTime';
import { brasiliaWallClockIso } from '../../lib/billingTime';
import type { useAuthStore } from '../../stores/authStore';

export const PRE_APPOINTMENTS_PAGE_SIZE = 5;

export function formatTimerSeconds(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatWorklogMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;
  if (remainingMins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${remainingMins}m`;
}

export function formatDurationBadge(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainingMins).padStart(2, '0')}`;
}

export function formatAttendanceType(type: AttendanceType): string {
  return type === 'ON_SITE' ? 'Presencial' : 'Remoto';
}

export function formatWorklogValue(value: number | null): string {
  return value === null || value === undefined
    ? '—'
    : `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export const valuationTypeLabels: Record<ValuationType, string> = {
  CONTRACT: 'Contrato',
  GUARANTEE: 'Garantia',
  BONUS: 'Bonificação',
  MANUAL: 'Valor manual',
};

export const LOCK_TEXT = {
  LIMIT: 'Encerrado automaticamente (limite da agenda)',
  PAUSE_EXPIRED: 'Encerrado automaticamente (pausa de 2 dias)',
  WINDOW_CLOSED: 'Encerrado automaticamente (janela da agenda fechada)',
} as const;

export function todayStr(): string {
  return brasiliaDateString();
}

export function toISO(day: string, timeOfDay: string): string {
  try {
    return brasiliaWallClockIso(day, timeOfDay);
  } catch {
    // Native date/time inputs are temporarily empty while the user edits.
    return '';
  }
}

export function formatTimeOfDay(iso: string, timeConvention?: 'UTC'): string {
  return timeConvention === 'UTC'
    ? brasiliaTimeString(new Date(iso))
    : storedIsoToWallClock(iso);
}

export type WorklogAuthUser = ReturnType<typeof useAuthStore.getState>['user'];
export type WorklogNextStage = NonNullable<Ticket['nextStages']>[number];
export type WorklogTimerControls = Pick<
  ActivityTimer,
  | 'timerSeconds'
  | 'timerActive'
  | 'timerPaused'
  | 'handleStartTimer'
  | 'handlePauseTimer'
  | 'handleResumeTimer'
  | 'handleStopTimer'
  | 'handleCancelTimer'
>;

export function formatWorklogDate(
  wl: Pick<Worklog, 'timeConvention' | 'startTime'>,
) {
  return wl.timeConvention === 'UTC'
    ? brasiliaDatePtBr(new Date(wl.startTime))
    : wl.startTime.slice(0, 10).split('-').reverse().join('/');
}
