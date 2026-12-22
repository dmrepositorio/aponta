// Célula do cabeçalho da grade: ordenação, arrasto, fixação, filtro, menu e redimensionamento
// (issue 678; era o corpo do `map` dos cabeçalhos).
import { useId, type RefObject } from 'react';
import { flexRender, type Header } from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Filter,
  MoreVertical,
} from 'lucide-react';
import { useEzGridColumnResize } from './useEzGridColumnResize';
import { cn } from './utils';
import type { EzGridLocalState } from './useEzGridLocalState';

export type EzGridHeaderCellActions = Pick<
  EzGridLocalState,
  | 'draggedColId'
  | 'dropTarget'
  | 'setDropTarget'
  | 'currentDensity'
  | 'activeFilterColumnId'
  | 'setActiveFilterColumnId'
  | 'activeMenuColumnId'
  | 'setActiveMenuColumnId'
> & {
  enableColumnFilters: boolean;
  enableColumnReorder: boolean;
  enableColumnResize: boolean;
  registerHeaderCellRef: (
    columnId: string,
  ) => (el: HTMLTableCellElement | null) => void;
  handleDragStart: (e: React.DragEvent, colId: string) => void;
  handleDragOver: (e: React.DragEvent, colId: string) => void;
  handleDrop: (e: React.DragEvent, targetColId: string) => void;
  handleDragEnd: () => void;
  pinnedStyle: (
    columnId: string,
    pinned: false | 'left' | 'right',
  ) => Record<string, number> | undefined;
  showGridCornerMenu: boolean;
  filterButtonRefs: RefObject<Map<string, HTMLButtonElement>>;
  enableColumnMenu: boolean;
  columnMenuButtonRefs: RefObject<Map<string, HTMLButtonElement>>;
};

export function EzEntityGridHeaderCell<T>({
  header,
  headerIndex,
  orderedHeaders,
  enableColumnFilters,
  enableColumnReorder,
  enableColumnResize,
  registerHeaderCellRef,
  handleDragStart,
  handleDragOver,
  handleDrop,
  handleDragEnd,
  draggedColId,
  dropTarget,
  setDropTarget,
  pinnedStyle,
  currentDensity,
  showGridCornerMenu,
  filterButtonRefs,
  activeFilterColumnId,
  setActiveFilterColumnId,
  enableColumnMenu,
  columnMenuButtonRefs,
  activeMenuColumnId,
  setActiveMenuColumnId,
}: EzGridHeaderCellActions & {
  header: Header<T, unknown>;
  headerIndex: number;
  orderedHeaders: Header<T, unknown>[];
}) {
  const labelId = useId();
  const { startResize, resizing } = useEzGridColumnResize(
    header,
    orderedHeaders,
  );
  const canSort = header.column.getCanSort();
  const HeaderLabel = canSort ? 'button' : 'span';
  const sortDirection = header.column.getIsSorted();
  const SortIcon =
    sortDirection === 'asc'
      ? ArrowUp
      : sortDirection === 'desc'
        ? ArrowDown
        : ArrowUpDown;
  const pinned = header.column.getIsPinned();
  const isLast = headerIndex === orderedHeaders.length - 1;
  const columnHeader = header.column.columnDef.header;
  const columnHeaderLabel =
    header.column.id === '__rowNumber__'
      ? 'Número da linha'
      : typeof columnHeader === 'string'
        ? columnHeader
        : (header.column.columnDef.id ?? header.column.id);
  const canFilter =
    enableColumnFilters &&
    header.column.id !== 'select' &&
    header.column.getCanFilter();
  const isFiltered = header.column.getIsFiltered();
  const isSpecialCol =
    header.column.id === '__rowNumber__' || header.column.id === 'select';
  const width = isSpecialCol
    ? (header.getContext().table.getState().columnSizing[header.column.id] ??
      header.getSize())
    : header.getSize();
  const isDraggable = enableColumnReorder && !isSpecialCol && !pinned;
  const dropSide =
    dropTarget?.id === header.column.id ? dropTarget.side : undefined;
  const showInsertion = isDraggable
    ? (event: React.DragEvent) => handleDragOver(event, header.column.id)
    : undefined;
  const canResizeColumn =
    enableColumnResize && !isSpecialCol && header.column.getCanResize();

  return (
    <th
      ref={registerHeaderCellRef(header.column.id)}
      aria-labelledby={labelId}
      aria-sort={
        sortDirection === 'asc'
          ? 'ascending'
          : sortDirection === 'desc'
            ? 'descending'
            : undefined
      }
      data-pinned={pinned || undefined}
      draggable={isDraggable}
      onDragStart={
        isDraggable ? (e) => handleDragStart(e, header.column.id) : undefined
      }
      onDragEnter={showInsertion}
      onDragOver={showInsertion}
      onDragLeave={
        dropSide
          ? (event) => {
              const next = event.relatedTarget;
              if (!(next instanceof Node && event.currentTarget.contains(next)))
                setDropTarget((current) =>
                  current?.id === header.column.id ? null : current,
                );
            }
          : undefined
      }
      onDrop={isDraggable ? (e) => handleDrop(e, header.column.id) : undefined}
      onDragEnd={isDraggable ? handleDragEnd : undefined}
      data-dragged={draggedColId === header.column.id ? 'true' : undefined}
      data-drop-side={dropSide}
      style={{
        ...pinnedStyle(header.column.id, pinned),
        width,
        minWidth: width,
      }}
      className={cn(
        'relative px-4 text-[13px] font-semibold text-gray-700 select-none bg-gray-80 transition-colors',
        currentDensity === 'compact' ? 'py-1.5' : 'py-3',
        !isLast && 'border-r border-gray-100',
        (canFilter || enableColumnMenu) &&
          '[@media(pointer:coarse)]:px-2 [@media(pointer:coarse)]:py-1',
        isLast && showGridCornerMenu && 'pr-10 [@media(pointer:coarse)]:pr-14',
        header.column.columnDef.meta?.hideBelowSm && 'hidden sm:table-cell',
        header.column.columnDef.meta?.align === 'right' && 'text-right',
        canSort && 'cursor-pointer',
        isDraggable && 'cursor-grab active:cursor-grabbing',
        dropSide && 'bg-brand-50/50',
        draggedColId === header.column.id && 'opacity-40',
        pinned && 'sticky z-10',
        pinned === 'left' && 'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
        pinned === 'right' && 'shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]',
      )}
      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
    >
      {/* Sankhya AG Grid sort indicator borders (sk-col-orderned-asc / desc) */}
      {sortDirection === 'asc' && (
        <span
          data-testid="sk-col-orderned-asc"
          className="absolute top-0 left-0 right-0 h-[2px] bg-brand-500"
        />
      )}
      {sortDirection === 'desc' && (
        <span
          data-testid="sk-col-orderned-desc"
          className="absolute top-0 left-0 right-0 h-[2px] bg-red-500"
        />
      )}

      <div className="flex items-center justify-between gap-1.5 w-full [@media(pointer:coarse)]:flex-col [@media(pointer:coarse)]:gap-0">
        <HeaderLabel
          type={canSort ? 'button' : undefined}
          aria-label={canSort ? `Ordenar por ${columnHeaderLabel}` : undefined}
          className={cn(
            'inline-flex items-center gap-1',
            header.column.id !== 'select' && 'truncate max-w-full',
            canSort && 'ez-focus-inset ez-touch-target cursor-pointer',
            header.column.columnDef.meta?.align === 'right' &&
              'flex-1 justify-end',
          )}
        >
          <span
            id={labelId}
            className={header.column.id === 'select' ? undefined : 'truncate'}
          >
            {flexRender(header.column.columnDef.header, header.getContext())}
          </span>
          {canSort && (
            <SortIcon
              aria-hidden="true"
              className={cn(
                'w-3.5 h-3.5 shrink-0',
                sortDirection === 'asc'
                  ? 'text-brand-600'
                  : sortDirection === 'desc'
                    ? 'text-red-600'
                    : 'text-gray-400',
              )}
            />
          )}
        </HeaderLabel>

        <div className="flex items-center gap-0.5 shrink-0">
          {canFilter && (
            <button
              ref={(el) => {
                if (el) filterButtonRefs.current.set(header.column.id, el);
                else filterButtonRefs.current.delete(header.column.id);
              }}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={activeFilterColumnId === header.column.id}
              aria-label={`Filtrar por ${columnHeaderLabel}`}
              title={`Filtrar por ${columnHeaderLabel}`}
              data-testid={`ez-grid-column-filter-${header.column.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveFilterColumnId(
                  activeFilterColumnId === header.column.id
                    ? null
                    : header.column.id,
                );
              }}
              className={cn(
                'ez-touch-target ez-focus-inset inline-flex items-center justify-center p-1 rounded hover:bg-gray-200 transition-colors cursor-pointer',
                isFiltered
                  ? 'text-brand-600 bg-brand-50 hover:bg-brand-100'
                  : 'text-gray-400 hover:text-gray-600',
              )}
            >
              <Filter className="w-3.5 h-3.5" />
            </button>
          )}

          {enableColumnMenu && header.column.id !== 'select' && (
            <button
              ref={(el) => {
                if (el) columnMenuButtonRefs.current.set(header.column.id, el);
                else columnMenuButtonRefs.current.delete(header.column.id);
              }}
              type="button"
              aria-haspopup="menu"
              aria-expanded={activeMenuColumnId === header.column.id}
              aria-label={`Menu da coluna ${columnHeaderLabel}`}
              title={`Menu da coluna ${columnHeaderLabel}`}
              data-testid={`ez-grid-column-menu-${header.column.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenuColumnId(
                  activeMenuColumnId === header.column.id
                    ? null
                    : header.column.id,
                );
              }}
              className="ez-touch-target ez-focus-inset inline-flex items-center justify-center p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-200 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {dropSide && (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-y-0 z-30 w-1 bg-brand-600',
            dropSide === 'before' ? 'left-0' : 'right-0',
          )}
        />
      )}
      {canResizeColumn && (
        <div
          onPointerDown={(event) => {
            if (event.button === 0)
              event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onMouseDown={startResize}
          onTouchStart={startResize}
          onClick={(e) => e.stopPropagation()}
          data-testid={`ez-entity-grid-resize-handle-${header.column.id}`}
          data-resizing={resizing ? 'true' : undefined}
          className={cn(
            'absolute top-0 right-0 h-full w-2 cursor-col-resize select-none touch-none z-20 hover:bg-brand-300/50',
            resizing && 'bg-brand-500/60',
          )}
        />
      )}
    </th>
  );
}
