import type { Worklog } from '../../hooks/useWorklogs';
import { formatAttendanceType } from './ticketWorklogsFormat';

export type WorklogSortField =
  'day' | 'author' | 'duration' | 'attendance' | 'billing' | 'value';
export type WorklogOrder = {
  sortField: WorklogSortField;
  sortDir: 'asc' | 'desc';
};
export type WorklogOrderControls = WorklogOrder & {
  onSort: (field: WorklogSortField) => void;
};
const names = new Intl.Collator('pt-BR', {
  sensitivity: 'base',
  numeric: true,
});

export function worklogAmount(entry: Worklog) {
  return entry.valueCents != null ? entry.valueCents / 100 : entry.value;
}

export function compareWorklogs(a: Worklog, b: Worklog, order: WorklogOrder) {
  const direction = order.sortDir === 'asc' ? 1 : -1;
  switch (order.sortField) {
    case 'author':
      return (
        direction *
        names.compare(a.author?.name || 'Técnico', b.author?.name || 'Técnico')
      );
    case 'attendance':
      return (
        direction *
        names.compare(
          formatAttendanceType(a.attendanceType),
          formatAttendanceType(b.attendanceType),
        )
      );
    case 'duration':
      return direction * (a.minutes - b.minutes);
    case 'billing':
      return direction * (Number(b.billable) - Number(a.billable));
    case 'value': {
      const left = worklogAmount(a),
        right = worklogAmount(b);
      // Valor ausente não equivale a um atendimento gratuito e fica sempre no fim.
      if (left == null || right == null)
        return Number(left == null) - Number(right == null);
      return direction * (left - right);
    }
    case 'day':
      return direction * (Date.parse(a.startTime) - Date.parse(b.startTime));
  }
}
