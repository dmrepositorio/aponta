// Avisos da grade para a tela: a seleção (depois da montagem) e a faixa e o total filtrado da
// paginação (issue 678). Chamado no mesmo ponto da ordem dos hooks do `EzEntityGrid`.
import { useEffect, useRef } from 'react';
import type { Table } from '@tanstack/react-table';
import type { EzEntityGridProps } from './ezEntityGridTypes';
import type { EzGridLocalState } from './useEzGridLocalState';

export function useEzGridReporting<T>({
  table,
  rowSelection,
  onSelectionChange,
  onPaginationInfoChange,
  pagination,
}: Pick<EzGridLocalState, 'rowSelection' | 'pagination'> &
  Pick<EzEntityGridProps<T>, 'onSelectionChange' | 'onPaginationInfoChange'> & {
    table: Table<T>;
  }) {
  // Use o conjunto filtrado antes da paginação: mudar de página mantém a seleção.
  const visibleRows = table.getFilteredRowModel().rowsById;
  const hasHiddenSelection =
    !!table.options.getRowId &&
    Object.keys(rowSelection).some((id) => !Object.hasOwn(visibleRows, id));
  useEffect(() => {
    if (!hasHiddenSelection) return;
    table.setRowSelection((previous) =>
      Object.fromEntries(
        Object.entries(previous).filter(([id]) =>
          Object.hasOwn(visibleRows, id),
        ),
      ),
    );
  }, [hasHiddenSelection, table, visibleRows]);

  const isInitialSelectionRender = useRef(true);
  useEffect(() => {
    if (isInitialSelectionRender.current) {
      isInitialSelectionRender.current = false;
      return;
    }
    if (!onSelectionChange || hasHiddenSelection) return;
    const selectedRows = table
      .getSelectedRowModel()
      .rows.map((row) => row.original);
    onSelectionChange(selectedRows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowSelection]);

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
}
