// Datas, rótulos, cores, horas da grade e o posicionamento dos compromissos da Agenda (issue 672).
import type { Appointment, AppointmentType } from '../../hooks/useAppointments';

export function formatDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const TYPE_LABELS: Record<AppointmentType, string> = {
  AGENDA: 'Agenda',
  VACATION: 'Férias',
  ABSENCE: 'Ausência',
};

export const GRID_START_HOUR = 0;
export const TODAY_SCROLL_MARGIN_HOURS = 2;
export const HOURS = Array.from({ length: 24 }, (_, i) => i + GRID_START_HOUR); // 00 to 23

// Pontos de atendente na barra lateral: tokens do DS (o nome vem sempre ao lado, a cor não é o único canal).
export const ATTENDANT_COLORS = [
  'var(--color-brand-600)',
  'var(--color-petroleum-500)',
  'var(--color-green-700)',
  'var(--color-yellow-800)',
  'var(--color-red-600)',
  'var(--color-petroleum-300)',
  'var(--color-brand-800)',
  'var(--color-gray-400)',
];

// Cor por tipo (token do DS). Texto branco sobre estes fundos tem contraste >= 4,5:1:
// petroleum-500 ~8,6:1, green-700 ~8,0:1, yellow-800 ~5,0:1.
export const TYPE_BG: Record<AppointmentType, string> = {
  AGENDA: 'bg-petroleum-500',
  VACATION: 'bg-green-700',
  ABSENCE: 'bg-yellow-800',
};

export interface PositionedAppointment {
  appointment: Appointment;
  top: number;
  height: number;
  colIndex: number;
  totalCols: number;
}

export type ScheduleViewMode = 'mes' | 'semana' | 'dia' | 'lista';

// Layout algorithm: Calculate vertical position and horizontal overlap per day (era o corpo do
// useMemo de `appointmentsByDay` na página, que continua chamando esta função no mesmo memo).
export function positionAppointmentsByDay(
  filteredAppointments: Appointment[],
  visibleDays: Date[],
) {
  const map: Record<string, PositionedAppointment[]> = {};

  visibleDays.forEach((day) => {
    const dateStr = formatDateKey(day);
    map[dateStr] = [];
  });

  const dayGrouped: Record<string, Appointment[]> = {};
  filteredAppointments.forEach((app) => {
    const dayKey = formatDateKey(new Date(app.startTime));
    if (!dayGrouped[dayKey]) dayGrouped[dayKey] = [];
    dayGrouped[dayKey].push(app);
  });

  Object.keys(dayGrouped).forEach((dayKey) => {
    const apps = dayGrouped[dayKey].sort(
      (a, b) =>
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
    );

    // Compute overlapping clusters
    const clusters: Appointment[][] = [];
    apps.forEach((app) => {
      const appStart = new Date(app.startTime).getTime();
      let placed = false;
      for (const cluster of clusters) {
        const clusterEnd = Math.max(
          ...cluster.map((c) => new Date(c.endTime).getTime()),
        );
        if (appStart < clusterEnd) {
          cluster.push(app);
          placed = true;
          break;
        }
      }
      if (!placed) {
        clusters.push([app]);
      }
    });

    const positioned: PositionedAppointment[] = [];
    clusters.forEach((cluster) => {
      const totalCols = cluster.length;
      cluster.forEach((app, colIndex) => {
        const s = new Date(app.startTime);
        const e = new Date(app.endTime);

        const startHour = s.getHours() + s.getMinutes() / 60;
        const endHour = e.getHours() + e.getMinutes() / 60;

        const top = Math.max((startHour - GRID_START_HOUR) * 56, 0);
        const duration = Math.max(endHour - startHour, 0.5);
        const height = Math.max(duration * 56 - 4, 32);

        positioned.push({
          appointment: app,
          top,
          height,
          colIndex,
          totalCols,
        });
      });
    });

    map[dayKey] = positioned;
  });

  return map;
}
