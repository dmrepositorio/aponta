// Linha de dados da grade, com as células (fixação, truncamento, alinhamento) (issue 678).
import { flexRender, type Row } from '@tanstack/react-table';
import { cn } from './utils';
import type { EzGridHeaderCellActions } from './EzEntityGridHeaderCell';
import type { EzGridLocalState } from './useEzGridLocalState';

export function EzEntityGridDataRow<T>({
  row,
  rowIndex,
  focusedRowIndex,
  setFocusedRowIndex,
  onRowDoubleClick,
  zebraStriping,
  pinnedStyle,
  currentDensity,
}: Pick<
  EzGridLocalState,
  'focusedRowIndex' | 'setFocusedRowIndex' | 'currentDensity'
> &
  Pick<EzGridHeaderCellActions, 'pinnedStyle'> & {
    row: Row<T>;
    rowIndex: number;
    onRowDoubleClick?: (row: T) => void;
    zebraStriping: boolean;
  }) {
  const isSelected = row.getIsSelected();
  const isFocused = focusedRowIndex === rowIndex;
  const isEven = rowIndex % 2 === 1;

  return (
    <tr
      data-selected={isSelected || undefined}
      onClick={() => setFocusedRowIndex(rowIndex)}
      onDoubleClick={
        onRowDoubleClick ? () => onRowDoubleClick(row.original) : undefined
      }
      className={cn(
        'border-t border-gray-200 group transition-colors',
        onRowDoubleClick && 'cursor-pointer',
        isSelected
          ? 'bg-brand-50'
          : zebraStriping && isEven
            ? 'bg-gray-50/60 hover:bg-grid-row-hover'
            : 'bg-surface hover:bg-grid-row-hover',
        isFocused && 'outline-1 outline-brand-500 outline-offset-[-1px]',
      )}
    >
      {[
        ...row.getLeftVisibleCells(),
        ...row.getCenterVisibleCells(),
        ...row.getRightVisibleCells(),
      ].map((cell, cellIndex, allCells) => {
        const pinned = cell.column.getIsPinned();
        const isLastCell = cellIndex === allCells.length - 1;
        const meta = cell.column.columnDef.meta;
        return (
          <td
            key={cell.id}
            data-pinned={pinned || undefined}
            title={meta?.truncate ? String(cell.getValue() ?? '') : undefined}
            style={{
              ...pinnedStyle(cell.column.id, pinned),
              width: cell.column.getSize(),
              minWidth: cell.column.getSize(),
              maxWidth: meta?.truncate ? cell.column.getSize() : undefined,
            }}
            className={cn(
              'px-4 text-[13px] text-gray-900',
              currentDensity === 'compact' ? 'py-1' : 'py-3',
              !isLastCell && 'border-r border-gray-100',
              meta?.truncate && 'truncate',
              meta?.align === 'right' && 'text-right tabular-nums',
              meta?.hideBelowSm && 'hidden sm:table-cell',
              pinned && 'sticky z-10',
              pinned &&
                (isSelected
                  ? 'bg-brand-50'
                  : 'bg-surface group-hover:bg-grid-row-hover'),
              pinned === 'left' && 'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
              pinned === 'right' && 'shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]',
            )}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        );
      })}
    </tr>
  );
}
