// Linha de grupo da grade (rótulo e contagem), que expande e recolhe ao clicar (issue 678).
import type { Header, Row } from '@tanstack/react-table';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from './utils';

export function EzEntityGridGroupRow<T>({
  row,
  orderedHeaders,
  currentDensity,
}: {
  row: Row<T>;
  orderedHeaders: Header<T, unknown>[];
  currentDensity: 'compact' | 'comfortable';
}) {
  const toggleExpanded = row.getToggleExpandedHandler();
  const rawGroupingValue = row.getValue(row.groupingColumnId ?? '');
  const groupLabel =
    rawGroupingValue === undefined || rawGroupingValue === null
      ? '(Sem valor)'
      : String(rawGroupingValue);
  return (
    <tr
      data-testid="ez-entity-grid-group-row"
      role="button"
      tabIndex={0}
      className="border-t border-gray-200 bg-gray-80 cursor-pointer hover:bg-gray-80/80 ez-focus-inset"
      onClick={toggleExpanded}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleExpanded();
        }
      }}
    >
      <td
        colSpan={orderedHeaders.length}
        className={cn(
          'px-4 text-[13px] font-semibold text-gray-900',
          currentDensity === 'compact' ? 'py-1' : 'py-3',
        )}
      >
        <span className="inline-flex items-center gap-2">
          {row.getIsExpanded() ? (
            <ChevronDown aria-hidden className="w-3.5 h-3.5 text-gray-500" />
          ) : (
            <ChevronRight aria-hidden className="w-3.5 h-3.5 text-gray-500" />
          )}
          {groupLabel}
          <span className="inline-flex items-center justify-center min-w-[1.25rem] px-1.5 py-0.5 rounded-full bg-gray-200 text-[11px] font-medium text-gray-700">
            {row.subRows.length}
          </span>
        </span>
      </td>
    </tr>
  );
}
