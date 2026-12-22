// Estado local da grade (densidade, ordenação, seleção, filtros, colunas, arrasto, fixação,
// agrupamento, menus, foco e paginação), com os efeitos que acompanham as props (issue 678). Chamado
// no mesmo ponto da ordem dos hooks do `EzEntityGrid`.
import { useEffect, useState } from 'react';
import type {
  ColumnFiltersState,
  RowSelectionState,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table';
import type { EzEntityGridProps } from './ezEntityGridTypes';

export type EzGridLocalState = ReturnType<typeof useEzGridLocalState>;

export function useEzGridLocalState({
  density,
  initialColumnVisibility,
  columnOrder,
  columnSizing,
  pinnedColumns,
  groupBy,
  pageSize,
  dataLength,
}: Pick<
  EzEntityGridProps<unknown>,
  | 'initialColumnVisibility'
  | 'columnOrder'
  | 'columnSizing'
  | 'pinnedColumns'
  | 'groupBy'
  | 'pageSize'
> & {
  density: 'compact' | 'comfortable';
  dataLength: number;
}) {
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
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    side: 'before' | 'after';
  } | null>(null);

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
    pageSize: pageSize ?? Math.max(dataLength, 1),
  });

  useEffect(() => {
    if (pageSize !== undefined) {
      setPagination((prev) =>
        prev.pageSize === pageSize ? prev : { ...prev, pageSize },
      );
    }
  }, [pageSize]);

  return {
    currentDensity,
    setCurrentDensity,
    sorting,
    setSorting,
    rowSelection,
    setRowSelection,
    columnFilters,
    setColumnFilters,
    columnVisibility,
    setColumnVisibility,
    columnOrderState,
    setColumnOrderState,
    columnSizingState,
    setColumnSizingState,
    draggedColId,
    setDraggedColId,
    dropTarget,
    setDropTarget,
    localPinnedColumns,
    setLocalPinnedColumns,
    localGroupBy,
    setLocalGroupBy,
    activeFilterColumnId,
    setActiveFilterColumnId,
    activeMenuColumnId,
    setActiveMenuColumnId,
    isCornerMenuOpen,
    setIsCornerMenuOpen,
    isStatisticsModalOpen,
    setIsStatisticsModalOpen,
    isColumnConfigModalOpen,
    setIsColumnConfigModalOpen,
    focusedRowIndex,
    setFocusedRowIndex,
    pagination,
    setPagination,
  };
}
