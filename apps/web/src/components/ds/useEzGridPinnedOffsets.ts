// Cabeçalhos na ordem (esquerda, centro, direita) e o deslocamento medido de cada coluna fixada
// (issue 678). Chamado no mesmo ponto da ordem dos hooks do `EzEntityGrid`.
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ColumnDef,
  ColumnPinningState,
  Table,
  VisibilityState,
} from '@tanstack/react-table';
import type { EzGridLocalState } from './useEzGridLocalState';

export function useEzGridPinnedOffsets<T>(
  table: Table<T>,
  columnPinning: ColumnPinningState,
  resolvedColumns: ColumnDef<T>[],
  columnVisibility: VisibilityState,
  gridData: T[],
  {
    setLocalPinnedColumns,
    setLocalGroupBy,
  }: Pick<EzGridLocalState, 'setLocalPinnedColumns' | 'setLocalGroupBy'>,
) {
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
  }, [pinnedColumnsKey, gridData]);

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

  return {
    orderedHeaders,
    registerHeaderCellRef,
    pinnedStyle,
    handleToggleColumnPin,
    handleToggleColumnGroup,
    handleScrollToColumn,
  };
}
