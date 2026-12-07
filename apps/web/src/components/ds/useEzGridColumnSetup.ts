// Opções de tamanho de página, fixação, agrupamento, expansão e as colunas resolvidas da grade
// (issue 678). Chamado no mesmo ponto da ordem dos hooks.
import { useMemo, useState } from 'react';
import type {
  ColumnDef,
  ColumnPinningState,
  ExpandedState,
  GroupingState,
} from '@tanstack/react-table';
import { resolveEzGridColumns } from './ezEntityGridColumns';
import type { EzEntityGridProps } from './ezEntityGridTypes';

export function useEzGridColumnSetup<T>({
  pageSizeOptions,
  pageSize,
  localPinnedColumns,
  localGroupBy,
  columns,
  selectable,
  showRowNumbers,
  rowNumberLabel,
  compactBelowSm,
}: Pick<EzEntityGridProps<T>, 'pageSizeOptions' | 'pageSize' | 'columns'> & {
  localPinnedColumns: { left: string[]; right: string[] };
  localGroupBy: string[];
  selectable: boolean;
  showRowNumbers: boolean;
  rowNumberLabel: string;
  compactBelowSm: boolean;
}) {
  const defaultPageSizeOptions = useMemo(() => [5, 10, 20, 50, 100], []);
  const resolvedPageSizeOptions = useMemo(() => {
    const base = pageSizeOptions ?? defaultPageSizeOptions;
    if (pageSize !== undefined && !base.includes(pageSize)) {
      return [...base, pageSize].sort((a, b) => a - b);
    }
    return base;
  }, [pageSizeOptions, defaultPageSizeOptions, pageSize]);

  const columnPinning = useMemo<ColumnPinningState>(
    () => ({ left: localPinnedColumns.left, right: localPinnedColumns.right }),
    [localPinnedColumns],
  );

  const grouping = useMemo<GroupingState>(
    () => (localGroupBy && localGroupBy.length > 0 ? [localGroupBy[0]] : []),
    [localGroupBy],
  );
  const [expanded, setExpanded] = useState<ExpandedState>({});

  const resolvedColumns = useMemo<ColumnDef<T>[]>(
    () =>
      resolveEzGridColumns(columns, {
        selectable,
        showRowNumbers,
        rowNumberLabel,
        compactBelowSm,
      }),
    [columns, selectable, showRowNumbers, rowNumberLabel, compactBelowSm],
  );

  return {
    resolvedPageSizeOptions,
    columnPinning,
    grouping,
    expanded,
    setExpanded,
    resolvedColumns,
  };
}
