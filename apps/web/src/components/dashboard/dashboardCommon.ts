// Formatos, ids das abas e tipos do Painel usados por mais de uma parte (issue 670).
import type { useDashboardSummary } from '../../hooks/useReports';

export function formatHoursAsClock(hours: number) {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatDateLabel(dateStr: string) {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export type DashboardTab = 'tickets' | 'chats' | 'recurso' | 'horas';
/** Distinct id prefixes: the page has two tab rows, and their ids must not collide. */
export const MAIN_TABS_PREFIX = 'dashboard';
export const PIE_TABS_PREFIX = 'dashboard-pie';
export type PieGrouping =
  'byAssignee' | 'byServiceDesk' | 'byOrganization' | 'byResource';

export function formatPercent(fraction: number) {
  const percent = Math.round(fraction * 100);
  return percent < 1 ? '<1%' : `${percent}%`;
}

export type DashboardSummary = NonNullable<
  ReturnType<typeof useDashboardSummary>['data']
>;
export type DashboardPanelProps = (tab: DashboardTab) => {
  role: 'tabpanel';
  id: string;
  'aria-labelledby': string;
};
