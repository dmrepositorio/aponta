// A tabela do `@tanstack/react-table` com o estado da grade (issue 678). Chamado no mesmo ponto da ordem
// dos hooks do `EzEntityGrid`.
import {
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnPinningState,
  type ExpandedState,
  type GroupingState,
} from '@tanstack/react-table';
import type { Dispatch, SetStateAction } from 'react';
import { inArrayFilter } from './ezEntityGridCompute';
import type { EzGridLocalState } from './useEzGridLocalState';

export function useEzGridTable<T>({
  rows,
  getRowId,
  resolvedColumns,
  sorting,
  rowSelection,
  pagination,
  columnPinning,
  grouping,
  expanded,
  columnFilters,
  columnVisibility,
  columnOrderState,
  columnSizingState,
  selectable,
  enableColumnFilters,
  enableColumnResize,
  setSorting,
  setRowSelection,
  setColumnFilters,
  setColumnVisibility,
  setColumnOrderState,
  setColumnSizingState,
  onColumnOrderChange,
  onColumnSizingChange,
  setPagination,
  setExpanded,
}: EzGridLocalState & {
  rows: T[];
  getRowId?: (row: T) => string;
  resolvedColumns: ColumnDef<T>[];
  columnPinning: ColumnPinningState;
  grouping: GroupingState;
  expanded: ExpandedState;
  setExpanded: Dispatch<SetStateAction<ExpandedState>>;
  selectable: boolean;
  enableColumnFilters: boolean;
  enableColumnResize: boolean;
  onColumnOrderChange?: (newOrder: string[]) => void;
  onColumnSizingChange?: (sizing: Record<string, number>) => void;
}) {
  const table = useReactTable<T>({
    data: rows,
    getRowId,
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

  return table;
}
