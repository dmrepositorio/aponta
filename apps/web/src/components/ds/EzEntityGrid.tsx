import { useCallback, useMemo, useRef, forwardRef, type Ref } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from './utils';
import { EzGridWrapper } from './EzGrid';
import type { NumericStatistic } from './EzGridStatisticsModal';
import type { EzEntityGridProps } from './ezEntityGridTypes';
import { createEzGridColumnDrag } from './createEzGridColumnDrag';
import {
  computeEzGridFooterValues,
  computeEzGridNumericStatistics,
  computeEzGridSelectedMetrics,
} from './ezEntityGridCompute';
import { EzEntityGridColumnOverlays } from './EzEntityGridColumnOverlays';
import { EzEntityGridDataRow } from './EzEntityGridDataRow';
import { EzEntityGridFooterRow } from './EzEntityGridFooterRow';
import { EzEntityGridGroupRow } from './EzEntityGridGroupRow';
import { EzEntityGridHeaderCell } from './EzEntityGridHeaderCell';
import { EzEntityGridModals } from './EzEntityGridModals';
import { EzEntityGridPagination } from './EzEntityGridPagination';
import { EzEntityGridStatusBar } from './EzEntityGridStatusBar';
import { EzEntityGridToolbar } from './EzEntityGridToolbar';
import { useEzGridColumnSetup } from './useEzGridColumnSetup';
import { useEzGridLocalState } from './useEzGridLocalState';
import { useEzGridPinnedOffsets } from './useEzGridPinnedOffsets';
import { useEzGridReporting } from './useEzGridReporting';
import { useEzGridTable } from './useEzGridTable';

// issue 678 (parte 2): o componente guarda a tabela, os refs, os efeitos de seleção e de paginação, os
// memos e os tratadores; o estado local, as colunas, os deslocamentos fixados, o arrasto, as contas
// e as partes da tela estão em arquivos EzEntityGrid*/ezEntityGrid*/useEzGrid* desta pasta.

// issue 676 (parte 1): os popovers, os modais e o tipo das props foram para arquivos próprios nesta
// pasta; o componente da grade continua aqui. O tipo segue exportado por este caminho.
export type { EzEntityGridProps } from './ezEntityGridTypes';

/* =========================================================================
   6. MAIN COMPONENT (EzEntityGridInner)
   ========================================================================= */
type EzEntityGridComponent = <T>(
  props: EzEntityGridProps<T> & { ref?: Ref<HTMLDivElement> },
) => React.ReactElement | null;

function EzEntityGridInner<T>(
  {
    columns,
    data,
    getRowId,
    tableLabel,
    taskbarButtons,
    onTaskbarAction,
    filters,
    onFilterChange,
    onApplyAll,
    selectable = false,
    showRowNumbers = false,
    enableColumnGrouping = true,
    rowNumberLabel = '#',
    compactBelowSm = false,
    onSelectionChange,
    onRowDoubleClick,
    pageSize,
    pageSizeOptions,
    onPageSizeChange,
    onPaginationInfoChange,
    showHorizontalScrollbar = true,
    alwaysShowHorizontalScrollbar = false,
    footerAggregations,
    pinnedColumns,
    groupBy,
    density = 'compact',
    enableColumnFilters = true,
    showStatusBar = true,
    showGridCornerMenu = true,
    enableColumnMenu = true,
    zebraStriping = true,
    enableKeyboardNavigation = true,
    initialColumnVisibility,
    enableColumnReorder = true,
    columnOrder,
    onColumnOrderChange,
    enableColumnResize = true,
    columnSizing,
    onColumnSizingChange,
    className,
    ...props
  }: EzEntityGridProps<T>,
  ref: Ref<HTMLDivElement>,
) {
  const localState = useEzGridLocalState({
    density,
    initialColumnVisibility,
    columnOrder,
    columnSizing,
    pinnedColumns,
    groupBy,
    pageSize,
    dataLength: data.length,
  });
  const { currentDensity, setCurrentDensity, rowSelection } = localState;
  const { columnFilters } = localState;
  const { draggedColId, setDraggedColId, dropTarget } = localState;
  const { setDropTarget, localPinnedColumns, setLocalPinnedColumns } =
    localState;
  const { localGroupBy, setLocalGroupBy, activeFilterColumnId } = localState;
  const { setActiveFilterColumnId, activeMenuColumnId, setActiveMenuColumnId } =
    localState;
  const { isCornerMenuOpen, setIsCornerMenuOpen, isStatisticsModalOpen } =
    localState;
  const {
    setIsStatisticsModalOpen,
    isColumnConfigModalOpen,
    setIsColumnConfigModalOpen,
  } = localState;
  const { focusedRowIndex, setFocusedRowIndex, pagination } = localState;

  const {
    resolvedPageSizeOptions,
    columnPinning,
    grouping,
    expanded,
    setExpanded,
    resolvedColumns,
  } = useEzGridColumnSetup<T>({
    pageSizeOptions,
    pageSize,
    localPinnedColumns,
    localGroupBy,
    columns,
    selectable,
    showRowNumbers,
    rowNumberLabel,
    compactBelowSm,
  });

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextSize = Number(e.target.value);
    table.setPageSize(nextSize);
    onPageSizeChange?.(nextSize);
  };

  const table = useEzGridTable<T>({
    ...localState,
    rows: data,
    getRowId,
    resolvedColumns,
    columnPinning,
    grouping,
    expanded,
    setExpanded,
    selectable,
    enableColumnFilters,
    enableColumnResize,
    onColumnOrderChange,
    onColumnSizingChange,
  });

  const { handleDragStart, handleDragOver, handleDrop, handleDragEnd } =
    createEzGridColumnDrag({
      enableColumnReorder,
      dropTarget,
      setDropTarget,
      draggedColId,
      setDraggedColId,
      table,
    });

  const filterButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const columnMenuButtonRefs = useRef<Map<string, HTMLButtonElement>>(
    new Map(),
  );
  const cornerMenuButtonRef = useRef<HTMLButtonElement>(null);

  const getColumnUniqueValues = useCallback(
    (columnId: string) => {
      const counts = new Map<string, number>();
      for (const row of table.getCoreRowModel().rows) {
        const raw = row.getValue(columnId);
        const val =
          raw === undefined || raw === null || raw === ''
            ? '(Vazio)'
            : String(raw);
        counts.set(val, (counts.get(val) ?? 0) + 1);
      }
      return Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => a.value.localeCompare(b.value));
    },
    [table],
  );

  useEzGridReporting({
    table,
    rowSelection,
    onSelectionChange,
    onPaginationInfoChange,
    pagination,
  });

  const showTaskbar = !!taskbarButtons && taskbarButtons.length > 0;
  const showFilterBar = !!filters;
  const showPagination = pageSize !== undefined;
  const showFooter =
    !!footerAggregations && Object.keys(footerAggregations).length > 0;

  const footerValues = useMemo<Record<string, number>>(
    () => computeEzGridFooterValues(table, footerAggregations, showFooter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, columnFilters, footerAggregations, showFooter],
  );

  const selectedMetrics = useMemo(
    () => computeEzGridSelectedMetrics(table, data, footerAggregations),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, rowSelection, data, footerAggregations],
  );

  // Overall statistics across the current filtered dataset for numeric columns
  const numericStatistics = useMemo<NumericStatistic[]>(
    () => computeEzGridNumericStatistics(table, data),
    [table, data],
  );

  const {
    orderedHeaders,
    registerHeaderCellRef,
    pinnedStyle,
    handleToggleColumnPin,
    handleToggleColumnGroup,
    handleScrollToColumn,
  } = useEzGridPinnedOffsets(table, data, {
    setLocalPinnedColumns,
    setLocalGroupBy,
  });

  // Keyboard navigation handler
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
    if (!enableKeyboardNavigation) return;
    // Quem digita numa célula editável não navega nem seleciona linha (o espaço digitado se perdia).
    if (
      (e.target as HTMLElement).closest(
        'input, textarea, select, button, a, [contenteditable=true]',
      )
    )
      return;
    const rows = table.getRowModel().rows;
    if (rows.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedRowIndex((prev) =>
        prev === null ? 0 : Math.min(prev + 1, rows.length - 1),
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedRowIndex((prev) => (prev === null ? 0 : Math.max(prev - 1, 0)));
    } else if (e.key === ' ' && focusedRowIndex !== null && selectable) {
      e.preventDefault();
      const targetRow = rows[focusedRowIndex];
      if (targetRow) {
        targetRow.toggleSelected();
      }
    }
  };

  return (
    <div
      ref={ref}
      className={cn('flex flex-col gap-3 w-full', className)}
      {...props}
    >
      <EzEntityGridToolbar
        showFilterBar={showFilterBar}
        filters={filters}
        onFilterChange={onFilterChange}
        onApplyAll={onApplyAll}
        showTaskbar={showTaskbar}
        taskbarButtons={taskbarButtons}
        setIsColumnConfigModalOpen={setIsColumnConfigModalOpen}
        onTaskbarAction={onTaskbarAction}
      />

      <div className="relative w-full">
        {/* AG Grid Corner Menu Button (Sankhya ag-grid-menu parity) */}
        {showGridCornerMenu && (
          <button
            ref={cornerMenuButtonRef}
            type="button"
            aria-label="Opções da grade"
            title="Opções da grade"
            data-testid="ez-grid-corner-menu-button"
            onClick={() => setIsCornerMenuOpen((prev) => !prev)}
            className="absolute top-1.5 right-1.5 z-20 p-1 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:items-center [@media(pointer:coarse)]:justify-center rounded-[6px] bg-white/90 hover:bg-white text-gray-500 hover:text-gray-900 border border-gray-200 shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Depois do ajuste manual, a soma das larguras define a tabela.
            Com w-full, o navegador redistribuiria o espaço entre as vizinhas. */}
        <EzGridWrapper
          tableClassName={
            Object.keys(localState.columnSizingState).length
              ? 'table-fixed w-px sm:min-w-0 [&_td]:overflow-hidden [&_td]:[overflow-wrap:anywhere]'
              : undefined
          }
          tableLabel={tableLabel}
          showHorizontalScrollbar={showHorizontalScrollbar}
          alwaysShowHorizontalScrollbar={alwaysShowHorizontalScrollbar}
        >
          <thead className="bg-gray-80">
            <tr>
              {orderedHeaders.map((header, headerIndex) => (
                <EzEntityGridHeaderCell
                  key={header.id}
                  header={header}
                  headerIndex={headerIndex}
                  orderedHeaders={orderedHeaders}
                  enableColumnFilters={enableColumnFilters}
                  enableColumnReorder={enableColumnReorder}
                  enableColumnResize={enableColumnResize}
                  registerHeaderCellRef={registerHeaderCellRef}
                  handleDragStart={handleDragStart}
                  handleDragOver={handleDragOver}
                  handleDrop={handleDrop}
                  handleDragEnd={handleDragEnd}
                  draggedColId={draggedColId}
                  dropTarget={dropTarget}
                  setDropTarget={setDropTarget}
                  pinnedStyle={pinnedStyle}
                  currentDensity={currentDensity}
                  showGridCornerMenu={showGridCornerMenu}
                  filterButtonRefs={filterButtonRefs}
                  activeFilterColumnId={activeFilterColumnId}
                  setActiveFilterColumnId={setActiveFilterColumnId}
                  enableColumnMenu={enableColumnMenu}
                  columnMenuButtonRefs={columnMenuButtonRefs}
                  activeMenuColumnId={activeMenuColumnId}
                  setActiveMenuColumnId={setActiveMenuColumnId}
                />
              ))}
            </tr>
          </thead>
          <tbody
            tabIndex={enableKeyboardNavigation ? 0 : undefined}
            onKeyDown={handleKeyDown}
            className="outline-none"
          >
            {table.getRowModel().rows.map((row, rowIndex) => {
              if (row.getIsGrouped()) {
                return (
                  <EzEntityGridGroupRow
                    key={row.id}
                    row={row}
                    orderedHeaders={orderedHeaders}
                    currentDensity={currentDensity}
                  />
                );
              }

              return (
                <EzEntityGridDataRow
                  key={row.id}
                  row={row}
                  rowIndex={rowIndex}
                  focusedRowIndex={focusedRowIndex}
                  setFocusedRowIndex={setFocusedRowIndex}
                  onRowDoubleClick={onRowDoubleClick}
                  zebraStriping={zebraStriping}
                  pinnedStyle={pinnedStyle}
                  currentDensity={currentDensity}
                />
              );
            })}
            {table.getRowModel().rows.length === 0 && (
              <tr>
                <td
                  colSpan={orderedHeaders.length}
                  className="px-4 py-6 text-center text-[13px] text-gray-500"
                >
                  Nenhum registro encontrado.
                </td>
              </tr>
            )}
          </tbody>
          {showFooter && (
            <EzEntityGridFooterRow
              orderedHeaders={orderedHeaders}
              footerValues={footerValues}
              pinnedStyle={pinnedStyle}
              currentDensity={currentDensity}
            />
          )}
        </EzGridWrapper>
      </div>

      {/* Status Bar with Counts & Selection Metrics (Sankhya datagrid-footer-rows-counter) */}
      {showStatusBar && (
        <EzEntityGridStatusBar
          table={table}
          dataLength={data.length}
          selectable={selectable}
          numericStatistics={numericStatistics}
          setIsStatisticsModalOpen={setIsStatisticsModalOpen}
          selectedMetrics={selectedMetrics}
        />
      )}

      <EzEntityGridColumnOverlays
        activeFilterColumnId={activeFilterColumnId}
        setActiveFilterColumnId={setActiveFilterColumnId}
        activeMenuColumnId={activeMenuColumnId}
        setActiveMenuColumnId={setActiveMenuColumnId}
        table={table}
        filterButtonRefs={filterButtonRefs}
        columnMenuButtonRefs={columnMenuButtonRefs}
        getColumnUniqueValues={getColumnUniqueValues}
        localGroupBy={localGroupBy}
        handleToggleColumnPin={handleToggleColumnPin}
        enableColumnGrouping={enableColumnGrouping}
        handleToggleColumnGroup={handleToggleColumnGroup}
        setIsColumnConfigModalOpen={setIsColumnConfigModalOpen}
      />

      <EzEntityGridModals
        isCornerMenuOpen={isCornerMenuOpen}
        setIsCornerMenuOpen={setIsCornerMenuOpen}
        cornerMenuButtonRef={cornerMenuButtonRef}
        currentDensity={currentDensity}
        setCurrentDensity={setCurrentDensity}
        table={table}
        setIsColumnConfigModalOpen={setIsColumnConfigModalOpen}
        setIsStatisticsModalOpen={setIsStatisticsModalOpen}
        handleScrollToColumn={handleScrollToColumn}
        isStatisticsModalOpen={isStatisticsModalOpen}
        numericStatistics={numericStatistics}
        isColumnConfigModalOpen={isColumnConfigModalOpen}
      />

      {/* Rich Pagination Controls */}
      {showPagination && (
        <EzEntityGridPagination
          tableLabel={tableLabel}
          table={table}
          handlePageSizeChange={handlePageSizeChange}
          resolvedPageSizeOptions={resolvedPageSizeOptions}
        />
      )}
    </div>
  );
}

/**
 * Aponta DS Entity Grid (visual behavior mirror of Sankhya DS `snk-grid`).
 * Composes `EzGridWrapper` (+ `@tanstack/react-table`), `EzTaskbar` and
 * `EzFilterBar` into a single generic, fully client-driven data grid with
 * sortable columns, optional multi-row selection, rich pagination, Excel-style
 * distinct-value filters with tabs, persistent AG Grid scrollbar, status bar,
 * AG Grid corner menu, grid statistics, and column configurator.
 */
export const EzEntityGrid = forwardRef(
  EzEntityGridInner,
) as EzEntityGridComponent;
(EzEntityGrid as unknown as { displayName?: string }).displayName =
  'EzEntityGrid';
