import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
  type Ref,
} from 'react';
import {
  ColumnDef,
  ColumnFiltersState,
  ColumnPinningState,
  ExpandedState,
  FilterFn,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  GroupingState,
  RowSelectionState,
  SortingState,
  VisibilityState,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  MoreVertical,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from './utils';
import { EzGridWrapper } from './EzGrid';
import { EzSelect } from './EzSelect';
import { EzTaskbar } from './EzTaskbar';
import { EzFilterBar } from './EzFilterBar';
import { EzColumnFilterPopover } from './EzColumnFilterPopover';
import { EzColumnMenuPopover } from './EzColumnMenuPopover';
import { EzGridColumnConfigModal } from './EzGridColumnConfigModal';
import { EzGridCornerMenuPopover } from './EzGridCornerMenuPopover';
import {
  EzGridStatisticsModal,
  type NumericStatistic,
} from './EzGridStatisticsModal';
import type { EzEntityGridProps } from './ezEntityGridTypes';

// issue 676 (parte 1): os popovers, os modais e o tipo das props foram para arquivos próprios nesta
// pasta; o componente da grade continua aqui. O tipo segue exportado por este caminho.
export type { EzEntityGridProps } from './ezEntityGridTypes';

const inArrayFilter: FilterFn<any> = (row, columnId, filterValue: unknown) => {
  if (!filterValue || !Array.isArray(filterValue)) return true;
  const raw = row.getValue(columnId);
  const formatted =
    raw === undefined || raw === null || raw === '' ? '(Vazio)' : String(raw);
  return (filterValue as string[]).includes(formatted);
};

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
  const [currentDensity, setCurrentDensity] = useState<
    'compact' | 'comfortable'
  >(density);

  useEffect(() => {
    setCurrentDensity(density);
  }, [density]);

  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    initialColumnVisibility ?? {},
  );
  const [columnOrderState, setColumnOrderState] = useState<string[]>(
    () => columnOrder ?? [],
  );
  useEffect(() => {
    if (columnOrder) {
      setColumnOrderState(columnOrder);
    }
  }, [columnOrder]);

  const [columnSizingState, setColumnSizingState] = useState<
    Record<string, number>
  >(() => columnSizing ?? {});
  useEffect(() => {
    if (columnSizing) {
      setColumnSizingState(columnSizing);
    }
  }, [columnSizing]);

  const [draggedColId, setDraggedColId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  const [localPinnedColumns, setLocalPinnedColumns] = useState<{
    left: string[];
    right: string[];
  }>({
    left: pinnedColumns?.left ?? [],
    right: pinnedColumns?.right ?? [],
  });

  useEffect(() => {
    setLocalPinnedColumns({
      left: pinnedColumns?.left ?? [],
      right: pinnedColumns?.right ?? [],
    });
  }, [pinnedColumns]);

  const [localGroupBy, setLocalGroupBy] = useState<string[]>(groupBy ?? []);
  useEffect(() => {
    setLocalGroupBy(groupBy ?? []);
  }, [groupBy]);

  const [activeFilterColumnId, setActiveFilterColumnId] = useState<
    string | null
  >(null);
  const [activeMenuColumnId, setActiveMenuColumnId] = useState<string | null>(
    null,
  );
  const [isCornerMenuOpen, setIsCornerMenuOpen] = useState(false);
  const [isStatisticsModalOpen, setIsStatisticsModalOpen] = useState(false);
  const [isColumnConfigModalOpen, setIsColumnConfigModalOpen] = useState(false);
  const [focusedRowIndex, setFocusedRowIndex] = useState<number | null>(null);

  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: pageSize ?? Math.max(data.length, 1),
  });

  useEffect(() => {
    if (pageSize !== undefined) {
      setPagination((prev) =>
        prev.pageSize === pageSize ? prev : { ...prev, pageSize },
      );
    }
  }, [pageSize]);

  const defaultPageSizeOptions = useMemo(() => [5, 10, 20, 50, 100], []);
  const resolvedPageSizeOptions = useMemo(() => {
    const base = pageSizeOptions ?? defaultPageSizeOptions;
    if (pageSize !== undefined && !base.includes(pageSize)) {
      return [...base, pageSize].sort((a, b) => a - b);
    }
    return base;
  }, [pageSizeOptions, defaultPageSizeOptions, pageSize]);

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextSize = Number(e.target.value);
    table.setPageSize(nextSize);
    onPageSizeChange?.(nextSize);
  };

  const columnPinning = useMemo<ColumnPinningState>(
    () => ({ left: localPinnedColumns.left, right: localPinnedColumns.right }),
    [localPinnedColumns],
  );

  const grouping = useMemo<GroupingState>(
    () => (localGroupBy && localGroupBy.length > 0 ? [localGroupBy[0]] : []),
    [localGroupBy],
  );
  const [expanded, setExpanded] = useState<ExpandedState>({});

  const resolvedColumns = useMemo<ColumnDef<T>[]>(() => {
    const leadingCols: ColumnDef<T>[] = [];
    if (showRowNumbers) {
      leadingCols.push({
        id: '__rowNumber__',
        meta: compactBelowSm ? { hideBelowSm: true } : undefined,
        enableSorting: false,
        enableResizing: false,
        size: 56,
        minSize: 56,
        maxSize: 56,
        header: () => (
          <span className="text-gray-400 font-mono text-[11px] select-none text-center block min-w-6">
            {rowNumberLabel}
          </span>
        ),
        cell: ({ row }) => (
          <span
            className="text-gray-400 font-mono text-[11px] select-none text-center block w-6"
            data-testid="ez-grid-row-number"
          >
            {row.index + 1}
          </span>
        ),
      });
    }
    if (selectable) {
      leadingCols.push({
        id: 'select',
        meta: compactBelowSm ? { hideBelowSm: true } : undefined,
        enableSorting: false,
        enableResizing: false,
        size: 44,
        minSize: 44,
        maxSize: 44,
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="Selecionar todas as linhas"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            className="w-4 h-4 rounded border-gray-300 text-brand-600 accent-brand-600 ez-focus"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label="Selecionar linha"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            className="w-4 h-4 rounded border-gray-300 text-brand-600 accent-brand-600 ez-focus"
          />
        ),
      });
    }
    return [...leadingCols, ...columns];
  }, [columns, selectable, showRowNumbers, rowNumberLabel, compactBelowSm]);

  const table = useReactTable<T>({
    data,
    columns: resolvedColumns,
    state: {
      sorting,
      rowSelection,
      pagination,
      columnPinning,
      grouping,
      expanded,
      columnFilters,
      columnVisibility,
      columnOrder: columnOrderState.length > 0 ? columnOrderState : undefined,
      columnSizing: columnSizingState,
    },
    enableRowSelection: selectable,
    enableGrouping: grouping.length > 0,
    enableFilters: enableColumnFilters,
    enableColumnResizing: enableColumnResize,
    columnResizeMode: 'onChange',
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: (updater) => {
      const nextOrder =
        typeof updater === 'function' ? updater(columnOrderState) : updater;
      setColumnOrderState(nextOrder);
      onColumnOrderChange?.(nextOrder);
    },
    onColumnSizingChange: (updater) => {
      const nextSizing =
        typeof updater === 'function' ? updater(columnSizingState) : updater;
      setColumnSizingState(nextSizing);
      onColumnSizingChange?.(nextSizing);
    },
    onPaginationChange: setPagination,
    onExpandedChange: setExpanded,
    filterFns: {
      inArray: inArrayFilter,
    },
    defaultColumn: {
      filterFn: inArrayFilter,
      minSize: 60,
      maxSize: 800,
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    paginateExpandedRows: false,
  });

  const handleDragStart = (e: React.DragEvent, colId: string) => {
    setDraggedColId(colId);
    e.dataTransfer.setData('text/plain', colId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, colId: string) => {
    if (
      enableColumnReorder &&
      colId !== '__rowNumber__' &&
      colId !== 'select'
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverColId !== colId) {
        setDragOverColId(colId);
      }
    }
  };

  const handleDrop = (e: React.DragEvent, targetColId: string) => {
    e.preventDefault();
    setDragOverColId(null);
    const sourceColId = e.dataTransfer.getData('text/plain') || draggedColId;
    setDraggedColId(null);
    if (!sourceColId || sourceColId === targetColId) return;
    if (targetColId === '__rowNumber__' || targetColId === 'select') return;

    const currentOrder = table.getAllLeafColumns().map((c) => c.id);
    const sourceIndex = currentOrder.indexOf(sourceColId);
    const targetIndex = currentOrder.indexOf(targetColId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const nextOrder = [...currentOrder];
    nextOrder.splice(sourceIndex, 1);
    nextOrder.splice(targetIndex, 0, sourceColId);

    setColumnOrderState(nextOrder);
    onColumnOrderChange?.(nextOrder);
  };

  const handleDragEnd = () => {
    setDraggedColId(null);
    setDragOverColId(null);
  };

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

  const isInitialSelectionRender = useRef(true);
  useEffect(() => {
    if (isInitialSelectionRender.current) {
      isInitialSelectionRender.current = false;
      return;
    }
    if (!onSelectionChange) return;
    const selectedRows = table
      .getSelectedRowModel()
      .rows.map((row) => row.original);
    onSelectionChange(selectedRows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowSelection]);

  const showTaskbar = !!taskbarButtons && taskbarButtons.length > 0;
  const showFilterBar = !!filters;
  const showPagination = pageSize !== undefined;
  const showFooter =
    !!footerAggregations && Object.keys(footerAggregations).length > 0;

  // MSA-13: expõe faixa e total filtrado para a toolbar do consumidor (mesma conta do rodapé).
  const paginationInfoCallbackRef = useRef(onPaginationInfoChange);
  paginationInfoCallbackRef.current = onPaginationInfoChange;
  const infoTotal = table.getFilteredRowModel().rows.length;
  const infoPageIndex = pagination.pageIndex;
  const infoPageSize = pagination.pageSize;
  const infoInicio = infoTotal === 0 ? 0 : infoPageIndex * infoPageSize + 1;
  const infoFim =
    infoTotal === 0
      ? 0
      : Math.min((infoPageIndex + 1) * infoPageSize, infoTotal);
  useEffect(() => {
    paginationInfoCallbackRef.current?.({
      inicio: infoInicio,
      fim: infoFim,
      total: infoTotal,
    });
  }, [infoInicio, infoFim, infoTotal]);

  const footerValues = useMemo<Record<string, number>>(() => {
    if (!showFooter) return {};
    const result: Record<string, number> = {};
    const filteredRows = table.getFilteredRowModel().rows;
    for (const [columnId, aggregation] of Object.entries(
      footerAggregations ?? {},
    )) {
      const values = filteredRows
        .map((row) => (row.original as Record<string, unknown>)[columnId])
        .filter((value): value is number => typeof value === 'number');

      if (values.length === 0) {
        result[columnId] = 0;
        continue;
      }

      switch (aggregation) {
        case 'sum':
          result[columnId] = values.reduce((acc, value) => acc + value, 0);
          break;
        case 'avg':
          result[columnId] =
            values.reduce((acc, value) => acc + value, 0) / values.length;
          break;
        case 'min':
          result[columnId] = Math.min(...values);
          break;
        case 'max':
          result[columnId] = Math.max(...values);
          break;
        case 'count':
          result[columnId] = values.length;
          break;
      }
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, columnFilters, footerAggregations, showFooter]);

  const selectedMetrics = useMemo(() => {
    const selectedRows = table.getSelectedRowModel().rows;
    if (selectedRows.length === 0) return null;

    const aggregationKeys = footerAggregations
      ? Object.keys(footerAggregations)
      : [];
    const firstRow = data[0] as Record<string, unknown> | undefined;

    let candidateKeys = aggregationKeys;
    if (candidateKeys.length === 0 && firstRow) {
      candidateKeys = Object.keys(firstRow).filter(
        (key) => typeof firstRow[key] === 'number' && key !== 'id',
      );
    }

    if (candidateKeys.length === 0) {
      return { count: selectedRows.length };
    }

    let sum = 0;
    let numericCount = 0;
    for (const row of selectedRows) {
      const orig = row.original as Record<string, unknown>;
      for (const key of candidateKeys) {
        const val = orig[key];
        if (typeof val === 'number') {
          sum += val;
          numericCount++;
        }
      }
    }

    if (numericCount === 0) {
      return { count: selectedRows.length };
    }

    return {
      count: selectedRows.length,
      sum,
      avg: sum / numericCount,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, rowSelection, data, footerAggregations]);

  // Overall statistics across the current filtered dataset for numeric columns
  const numericStatistics = useMemo<NumericStatistic[]>(() => {
    const rows = table.getFilteredRowModel().rows;
    if (rows.length === 0 || data.length === 0) return [];

    const stats: NumericStatistic[] = [];
    for (const col of table.getVisibleLeafColumns()) {
      if (col.id === 'select') continue;
      const values = rows
        .map((r) => r.getValue(col.id))
        .filter((v): v is number => typeof v === 'number' && !isNaN(v));

      if (values.length > 0) {
        const sum = values.reduce((a, b) => a + b, 0);
        const header = col.columnDef.header;
        const columnName = typeof header === 'string' ? header : col.id;
        stats.push({
          columnName,
          count: values.length,
          sum,
          avg: sum / values.length,
          min: Math.min(...values),
          max: Math.max(...values),
        });
      }
    }
    return stats;
  }, [table, data]);

  const formatFooterValue = (value: number) =>
    value.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const orderedHeaders = useMemo(
    () => [
      ...table.getLeftHeaderGroups().flatMap((group) => group.headers),
      ...table.getCenterHeaderGroups().flatMap((group) => group.headers),
      ...table.getRightHeaderGroups().flatMap((group) => group.headers),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, columnPinning, resolvedColumns, columnVisibility],
  );

  const headerCellRefs = useRef<Map<string, HTMLTableCellElement>>(new Map());
  const [pinnedOffsets, setPinnedOffsets] = useState<Record<string, number>>(
    {},
  );
  const registerHeaderCellRef = useCallback(
    (columnId: string) => (el: HTMLTableCellElement | null) => {
      if (el) headerCellRefs.current.set(columnId, el);
      else headerCellRefs.current.delete(columnId);
    },
    [],
  );

  const pinnedColumnsKey = useMemo(() => {
    const left = orderedHeaders
      .filter((header) => header.column.getIsPinned() === 'left')
      .map((header) => header.column.id);
    const right = orderedHeaders
      .filter((header) => header.column.getIsPinned() === 'right')
      .map((header) => header.column.id);
    return JSON.stringify({ left, right });
  }, [orderedHeaders]);

  useLayoutEffect(() => {
    const { left, right } = JSON.parse(pinnedColumnsKey) as {
      left: string[];
      right: string[];
    };
    const offsets: Record<string, number> = {};

    let leftAcc = 0;
    for (const columnId of left) {
      offsets[columnId] = leftAcc;
      leftAcc += headerCellRefs.current.get(columnId)?.offsetWidth ?? 0;
    }

    let rightAcc = 0;
    for (const columnId of [...right].reverse()) {
      offsets[columnId] = rightAcc;
      rightAcc += headerCellRefs.current.get(columnId)?.offsetWidth ?? 0;
    }

    setPinnedOffsets((previous) => {
      const previousKeys = Object.keys(previous);
      const nextKeys = Object.keys(offsets);
      const unchanged =
        previousKeys.length === nextKeys.length &&
        nextKeys.every((key) => previous[key] === offsets[key]);
      return unchanged ? previous : offsets;
    });
  }, [pinnedColumnsKey, data]);

  const pinnedStyle = (columnId: string, pinned: false | 'left' | 'right') =>
    pinned ? { [pinned]: pinnedOffsets[columnId] ?? 0 } : undefined;

  const handleToggleColumnPin = (colId: string) => {
    setLocalPinnedColumns((prev) => {
      if (prev.left.includes(colId)) {
        return { ...prev, left: prev.left.filter((id) => id !== colId) };
      }
      return { ...prev, left: [...prev.left, colId] };
    });
  };

  const handleToggleColumnGroup = (colId: string) => {
    setLocalGroupBy((prev) => (prev.includes(colId) ? [] : [colId]));
  };

  const handleScrollToColumn = (colId: string) => {
    const el = headerCellRefs.current.get(colId);
    if (el) {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  };

  // Keyboard navigation handler
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
    if (!enableKeyboardNavigation) return;
    // Quem digita numa célula editável não navega nem seleciona linha (o espaço digitado se perdia).
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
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
      {showFilterBar && (
        <EzFilterBar
          filters={filters ?? []}
          onFilterChange={onFilterChange ?? (() => undefined)}
          onApplyAll={onApplyAll ?? (() => undefined)}
        />
      )}

      {showTaskbar && (
        <EzTaskbar
          buttons={taskbarButtons ?? []}
          onAction={(action) => {
            if (action === 'CONFIGURATOR') {
              setIsColumnConfigModalOpen(true);
            }
            onTaskbarAction?.(action);
          }}
        />
      )}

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

        <EzGridWrapper
          tableLabel={tableLabel}
          showHorizontalScrollbar={showHorizontalScrollbar}
          alwaysShowHorizontalScrollbar={alwaysShowHorizontalScrollbar}
        >
          <thead className="bg-gray-80">
            <tr>
              {orderedHeaders.map((header, headerIndex) => {
                const canSort = header.column.getCanSort();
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
                  typeof columnHeader === 'string'
                    ? columnHeader
                    : (header.column.columnDef.id ?? header.column.id);
                const canFilter =
                  enableColumnFilters &&
                  header.column.id !== 'select' &&
                  header.column.getCanFilter();
                const isFiltered = header.column.getIsFiltered();
                const isSpecialCol =
                  header.column.id === '__rowNumber__' ||
                  header.column.id === 'select';
                const isDraggable = enableColumnReorder && !isSpecialCol;
                const canResizeColumn =
                  enableColumnResize &&
                  !isSpecialCol &&
                  header.column.getCanResize();

                return (
                  <th
                    key={header.id}
                    ref={registerHeaderCellRef(header.column.id)}
                    data-pinned={pinned || undefined}
                    draggable={isDraggable}
                    onDragStart={
                      isDraggable
                        ? (e) => handleDragStart(e, header.column.id)
                        : undefined
                    }
                    onDragOver={
                      isDraggable
                        ? (e) => handleDragOver(e, header.column.id)
                        : undefined
                    }
                    onDrop={
                      isDraggable
                        ? (e) => handleDrop(e, header.column.id)
                        : undefined
                    }
                    onDragEnd={isDraggable ? handleDragEnd : undefined}
                    data-dragged={
                      draggedColId === header.column.id ? 'true' : undefined
                    }
                    data-dragover={
                      dragOverColId === header.column.id ? 'true' : undefined
                    }
                    style={{
                      ...pinnedStyle(header.column.id, pinned),
                      width: header.getSize(),
                      minWidth: header.getSize(),
                    }}
                    className={cn(
                      'relative px-4 text-[13px] font-semibold text-gray-700 select-none bg-gray-80 transition-colors',
                      currentDensity === 'compact' ? 'py-1.5' : 'py-3',
                      !isLast && 'border-r border-gray-100',
                      isLast && showGridCornerMenu && 'pr-10',
                      header.column.columnDef.meta?.hideBelowSm &&
                        'hidden sm:table-cell',
                      header.column.columnDef.meta?.align === 'right' &&
                        'text-right',
                      canSort && 'cursor-pointer',
                      isDraggable && 'cursor-grab active:cursor-grabbing',
                      dragOverColId === header.column.id &&
                        'border-l-2 border-l-brand-600 bg-brand-50/50',
                      draggedColId === header.column.id && 'opacity-40',
                      pinned && 'sticky z-10',
                      pinned === 'left' &&
                        'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
                      pinned === 'right' &&
                        'shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]',
                    )}
                    onClick={
                      canSort
                        ? header.column.getToggleSortingHandler()
                        : undefined
                    }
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

                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 truncate',
                          header.column.columnDef.meta?.align === 'right' &&
                            'flex-1 justify-end',
                        )}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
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
                      </span>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {canFilter && (
                          <button
                            ref={(el) => {
                              if (el)
                                filterButtonRefs.current.set(
                                  header.column.id,
                                  el,
                                );
                              else
                                filterButtonRefs.current.delete(
                                  header.column.id,
                                );
                            }}
                            type="button"
                            aria-hidden="true"
                            tabIndex={-1}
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
                              'p-1 rounded hover:bg-gray-200 transition-colors cursor-pointer',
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
                              if (el)
                                columnMenuButtonRefs.current.set(
                                  header.column.id,
                                  el,
                                );
                              else
                                columnMenuButtonRefs.current.delete(
                                  header.column.id,
                                );
                            }}
                            type="button"
                            aria-hidden="true"
                            tabIndex={-1}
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
                            className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-200 transition-colors cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {canResizeColumn && (
                      <div
                        onMouseDown={header.getResizeHandler()}
                        onTouchStart={header.getResizeHandler()}
                        onClick={(e) => e.stopPropagation()}
                        data-testid={`ez-entity-grid-resize-handle-${header.column.id}`}
                        data-resizing={
                          header.column.getIsResizing() ? 'true' : undefined
                        }
                        className={cn(
                          'absolute top-0 right-0 h-full w-1.5 cursor-col-resize select-none touch-none z-20 hover:bg-brand-300/50',
                          header.column.getIsResizing() && 'bg-brand-500/60',
                        )}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody
            tabIndex={enableKeyboardNavigation ? 0 : undefined}
            onKeyDown={handleKeyDown}
            className="outline-none"
          >
            {table.getRowModel().rows.map((row, rowIndex) => {
              if (row.getIsGrouped()) {
                const toggleExpanded = row.getToggleExpandedHandler();
                const rawGroupingValue = row.getValue(
                  row.groupingColumnId ?? '',
                );
                const groupLabel =
                  rawGroupingValue === undefined || rawGroupingValue === null
                    ? '(Sem valor)'
                    : String(rawGroupingValue);
                return (
                  <tr
                    key={row.id}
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
                          <ChevronDown
                            aria-hidden
                            className="w-3.5 h-3.5 text-gray-500"
                          />
                        ) : (
                          <ChevronRight
                            aria-hidden
                            className="w-3.5 h-3.5 text-gray-500"
                          />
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

              const isSelected = row.getIsSelected();
              const isFocused = focusedRowIndex === rowIndex;
              const isEven = rowIndex % 2 === 1;

              return (
                <tr
                  key={row.id}
                  data-selected={isSelected || undefined}
                  onClick={() => setFocusedRowIndex(rowIndex)}
                  onDoubleClick={
                    onRowDoubleClick
                      ? () => onRowDoubleClick(row.original)
                      : undefined
                  }
                  className={cn(
                    'border-t border-gray-200 group transition-colors',
                    onRowDoubleClick && 'cursor-pointer',
                    isSelected
                      ? 'bg-brand-50'
                      : zebraStriping && isEven
                        ? 'bg-gray-50/60 hover:bg-grid-row-hover'
                        : 'bg-white hover:bg-grid-row-hover',
                    isFocused &&
                      'outline-1 outline-brand-500 outline-offset-[-1px]',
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
                        title={
                          meta?.truncate
                            ? String(cell.getValue() ?? '')
                            : undefined
                        }
                        style={{
                          ...pinnedStyle(cell.column.id, pinned),
                          width: cell.column.getSize(),
                          minWidth: cell.column.getSize(),
                          maxWidth: meta?.truncate
                            ? cell.column.getSize()
                            : undefined,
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
                              : 'bg-white group-hover:bg-grid-row-hover'),
                          pinned === 'left' &&
                            'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
                          pinned === 'right' &&
                            'shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]',
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    );
                  })}
                </tr>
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
                        pinned === 'left' &&
                          'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]',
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
          )}
        </EzGridWrapper>
      </div>

      {/* Status Bar with Counts & Selection Metrics (Sankhya datagrid-footer-rows-counter) */}
      {showStatusBar && (
        <div
          data-testid="ez-entity-grid-status-bar"
          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-[8px] text-[12px] text-gray-600 select-none"
        >
          <div className="flex items-center gap-3">
            <span
              data-testid="ez-entity-grid-total-count"
              className="font-medium text-gray-700"
            >
              {table.getState().columnFilters.length > 0
                ? `Filtradas: ${table.getFilteredRowModel().rows.length} de ${data.length} linhas`
                : `Total: ${data.length} linha${data.length !== 1 ? 's' : ''}`}
            </span>
            {selectable && (
              <>
                <span className="text-gray-300">|</span>
                <span data-testid="ez-entity-grid-selected-count">
                  {table.getSelectedRowModel().rows.length} selecionada
                  {table.getSelectedRowModel().rows.length !== 1 ? 's' : ''}
                </span>
              </>
            )}
            {numericStatistics.length > 0 && (
              <>
                <span className="text-gray-300">|</span>
                <button
                  type="button"
                  data-testid="ez-grid-open-statistics-button"
                  onClick={() => setIsStatisticsModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:text-brand-800 transition-colors cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Estatísticas
                </button>
              </>
            )}
          </div>

          {selectedMetrics && (
            <div
              data-testid="ez-entity-grid-selection-metrics"
              className="flex items-center gap-3 text-[12px] text-gray-600"
            >
              <span>Contagem: {selectedMetrics.count}</span>
              {selectedMetrics.sum !== undefined && (
                <>
                  <span className="text-gray-300">|</span>
                  <span>Soma: {formatFooterValue(selectedMetrics.sum)}</span>
                </>
              )}
              {selectedMetrics.avg !== undefined && (
                <>
                  <span className="text-gray-300">|</span>
                  <span>Média: {formatFooterValue(selectedMetrics.avg)}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Column Filter Popover */}
      {activeFilterColumnId &&
        (() => {
          const activeCol = table.getColumn(activeFilterColumnId);
          if (!activeCol) return null;
          const columnHeader = activeCol.columnDef.header;
          const label =
            typeof columnHeader === 'string'
              ? columnHeader
              : (activeCol.columnDef.id ?? activeCol.id);
          const triggerEl = filterButtonRefs.current.get(activeFilterColumnId);

          return (
            <EzColumnFilterPopover
              triggerElement={triggerEl}
              columnTitle={label}
              uniqueValues={getColumnUniqueValues(activeFilterColumnId)}
              currentFilter={activeCol.getFilterValue() as string[] | undefined}
              onApply={(selectedValues) => {
                activeCol.setFilterValue(selectedValues);
                setActiveFilterColumnId(null);
              }}
              onClose={() => setActiveFilterColumnId(null)}
            />
          );
        })()}

      {/* Column Menu Popover */}
      {activeMenuColumnId &&
        (() => {
          const col = table.getColumn(activeMenuColumnId);
          if (!col) return null;
          const header = col.columnDef.header;
          const title =
            typeof header === 'string' ? header : (col.columnDef.id ?? col.id);
          const triggerEl =
            columnMenuButtonRefs.current.get(activeMenuColumnId);

          return (
            <EzColumnMenuPopover
              triggerElement={triggerEl}
              columnTitle={title}
              canSort={col.getCanSort()}
              sortDirection={col.getIsSorted()}
              canFilter={col.getCanFilter()}
              isPinned={col.getIsPinned()}
              isGrouped={localGroupBy.includes(col.id)}
              onSortAsc={() => col.toggleSorting(false)}
              onSortDesc={() => col.toggleSorting(true)}
              onOpenFilter={() => setActiveFilterColumnId(activeMenuColumnId)}
              onTogglePin={() => handleToggleColumnPin(col.id)}
              onToggleGroup={
                enableColumnGrouping
                  ? () => handleToggleColumnGroup(col.id)
                  : undefined
              }
              onHideColumn={() => col.toggleVisibility(false)}
              onOpenColumnConfig={() => setIsColumnConfigModalOpen(true)}
              onClose={() => setActiveMenuColumnId(null)}
            />
          );
        })()}

      {/* Corner Menu Popover */}
      {isCornerMenuOpen && (
        <EzGridCornerMenuPopover
          triggerElement={cornerMenuButtonRef.current}
          density={currentDensity}
          onToggleDensity={() =>
            setCurrentDensity((prev) =>
              prev === 'compact' ? 'comfortable' : 'compact',
            )
          }
          onClearAllFilters={() => table.resetColumnFilters()}
          onOpenColumnConfig={() => setIsColumnConfigModalOpen(true)}
          onOpenStatistics={() => setIsStatisticsModalOpen(true)}
          columnsList={table
            .getAllLeafColumns()
            .filter((c) => c.id !== 'select' && c.id !== '__rowNumber__')
            .map((c) => ({
              id: c.id,
              label:
                typeof c.columnDef.header === 'string'
                  ? c.columnDef.header
                  : c.id,
            }))}
          onSelectColumn={handleScrollToColumn}
          onClose={() => setIsCornerMenuOpen(false)}
        />
      )}

      {/* Statistics Modal */}
      {isStatisticsModalOpen && (
        <EzGridStatisticsModal
          statistics={numericStatistics}
          onClose={() => setIsStatisticsModalOpen(false)}
        />
      )}

      {/* Column Config Modal */}
      {isColumnConfigModalOpen && (
        <EzGridColumnConfigModal
          columns={table
            .getAllLeafColumns()
            .filter((c) => c.id !== 'select' && c.id !== '__rowNumber__')
            .map((c) => ({
              id: c.id,
              label:
                typeof c.columnDef.header === 'string'
                  ? c.columnDef.header
                  : c.id,
              isVisible: c.getIsVisible(),
            }))}
          onToggleColumn={(colId) => {
            const col = table.getColumn(colId);
            if (col) col.toggleVisibility();
          }}
          onRestoreDefaults={() => table.resetColumnVisibility()}
          onClose={() => setIsColumnConfigModalOpen(false)}
        />
      )}

      {/* Rich Pagination Controls */}
      {showPagination &&
        (() => {
          const totalCount = table.getFilteredRowModel().rows.length;
          const currentPageIndex = table.getState().pagination.pageIndex;
          const currentPageSize = table.getState().pagination.pageSize;
          const recordStart =
            totalCount === 0 ? 0 : currentPageIndex * currentPageSize + 1;
          const recordEnd =
            totalCount === 0
              ? 0
              : Math.min((currentPageIndex + 1) * currentPageSize, totalCount);
          const recordCountText = `${recordStart}-${recordEnd} de ${totalCount}`;

          return (
            <div className="flex flex-col items-stretch gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="ez-entity-grid-page-size-select"
                  className="text-[13px] text-gray-500 select-none"
                >
                  Linhas por página:
                </label>
                <EzSelect
                  id="ez-entity-grid-page-size-select"
                  aria-label="Linhas por página:"
                  variant="compact"
                  className="w-auto"
                  value={table.getState().pagination.pageSize}
                  onChange={handlePageSizeChange}
                >
                  {resolvedPageSizeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </EzSelect>
              </div>

              <div className="flex items-center gap-3">
                <span
                  data-testid="ez-entity-grid-pagination-count"
                  className="text-[13px] text-gray-500 font-medium select-none"
                >
                  {recordCountText}
                </span>
                <span className="text-[13px] text-gray-500 select-none">
                  Página {table.getState().pagination.pageIndex + 1} de{' '}
                  {Math.max(table.getPageCount(), 1)}
                </span>
                <button
                  type="button"
                  aria-label="Página anterior"
                  title="Página anterior"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                  className={cn(
                    'inline-flex items-center justify-center h-11 w-11 sm:h-[32px] sm:w-[32px] rounded-[8px] text-gray-500 transition-colors',
                    'hover:bg-gray-80 hover:text-gray-900',
                    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
                  )}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Próxima página"
                  title="Próxima página"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                  className={cn(
                    'inline-flex items-center justify-center h-11 w-11 sm:h-[32px] sm:w-[32px] rounded-[8px] text-gray-500 transition-colors',
                    'hover:bg-gray-80 hover:text-gray-900',
                    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
                  )}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })()}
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
