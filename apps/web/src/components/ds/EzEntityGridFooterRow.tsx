// Linha de totais no rodapé da grade (issue 678).
import type { Header } from '@tanstack/react-table';
import { formatFooterValue } from './ezEntityGridCompute';
import type { EzGridHeaderCellActions } from './EzEntityGridHeaderCell';
import { cn } from './utils';

export function EzEntityGridFooterRow<T>({
  orderedHeaders,
  footerValues,
  pinnedStyle,
  currentDensity,
}: Pick<EzGridHeaderCellActions, 'pinnedStyle' | 'currentDensity'> & {
  orderedHeaders: Header<T, unknown>[];
  footerValues: Record<string, number>;
}) {
  return (
    <tfoot>
      <tr
        data-testid="ez-entity-grid-footer-row"
        className="border-t-2 border-gray-200 bg-gray-80 font-semibold"
      >
        {orderedHeaders.map((header, headerIndex) => {
          const columnId = header.column.id;
          const value = footerValues[columnId];
          const pinned = header.column.getIsPinned();
          const isLastCell = headerIndex === orderedHeaders.length - 1;
          return (
            <td
              key={columnId}
              data-pinned={pinned || undefined}
              style={pinnedStyle(columnId, pinned)}
              className={cn(
                'px-4 text-[13px] font-semibold text-gray-900',
                currentDensity === 'compact' ? 'py-1' : 'py-3',
                !isLastCell && 'border-r border-gray-100',
                pinned && 'sticky z-10 bg-gray-80',
                pinned === 'left' && 'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
                pinned === 'right' &&
                  'shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]',
              )}
            >
              {value !== undefined ? formatFooterValue(value) : ''}
            </td>
          );
        })}
      </tr>
    </tfoot>
  );
}
