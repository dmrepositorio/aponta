import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

// Peças comuns às tabelas de Carga de Trabalho e de Faturamento da
// ReportsPage, separadas da página para ela ficar abaixo de 500 linhas.

// REP-04: ordenação por coluna no cliente (ainda sem paginação nem CSV; ver #420).
export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

export const nextSort = (previous: SortState, key: string): SortState =>
  previous?.key === key
    ? { key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
    : { key, dir: 'asc' };

export function sortRows<T>(
  rows: T[],
  sort: SortState,
  values: Record<string, (row: T) => string | number>,
): T[] {
  const read = sort && values[sort.key];
  if (!sort || !read) return rows;
  const factor = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = read(a);
    const right = read(b);
    if (typeof left === 'number' && typeof right === 'number') {
      return (left - right) * factor;
    }
    return String(left).localeCompare(String(right), 'pt-BR') * factor;
  });
}

export const formatHours = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
};

export function SortableTh({
  columnKey,
  compactLabelClassName,
  label,
  icon,
  align = 'left',
  describedBy,
  sort,
  onSort,
}: {
  columnKey: string;
  compactLabelClassName?: string;
  label: string;
  icon?: ReactNode;
  align?: 'left' | 'right';
  describedBy?: string;
  sort: SortState;
  onSort: (key: string) => void;
}) {
  const active = sort?.key === columnKey;
  const SortIcon = sort?.dir === 'desc' ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-label={label}
      aria-sort={
        active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
      }
      aria-describedby={describedBy}
      className={`px-4 py-3 font-semibold text-gray-700 ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      {compactLabelClassName && (
        <span className={compactLabelClassName}>{label}</span>
      )}
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-control outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {icon}
        {label}
        {active && <SortIcon aria-hidden="true" className="h-3 w-3" />}
      </button>
    </th>
  );
}
