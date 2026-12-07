// Filtro "está na lista", totais do rodapé, métricas da seleção, estatísticas e o formato numérico
// do `EzEntityGrid` (issue 678). Eram corpos de `useMemo` do componente; os memos continuam lá, com as
// mesmas dependências, chamando estas funções.
import type { FilterFn, Table } from '@tanstack/react-table';
import type { EzEntityGridProps } from './ezEntityGridTypes';
import type { NumericStatistic } from './EzGridStatisticsModal';

export const inArrayFilter: FilterFn<any> = (
  row,
  columnId,
  filterValue: unknown,
) => {
  if (!filterValue || !Array.isArray(filterValue)) return true;
  const raw = row.getValue(columnId);
  const formatted =
    raw === undefined || raw === null || raw === '' ? '(Vazio)' : String(raw);
  return (filterValue as string[]).includes(formatted);
};

export function computeEzGridFooterValues<T>(
  table: Table<T>,
  footerAggregations: EzEntityGridProps<T>['footerAggregations'],
  showFooter: boolean,
): Record<string, number> {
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
}

export function computeEzGridSelectedMetrics<T>(
  table: Table<T>,
  gridData: T[],
  footerAggregations: EzEntityGridProps<T>['footerAggregations'],
) {
  const selectedRows = table.getSelectedRowModel().rows;
  if (selectedRows.length === 0) return null;

  const aggregationKeys = footerAggregations
    ? Object.keys(footerAggregations)
    : [];
  const firstRow = gridData[0] as Record<string, unknown> | undefined;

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
}

export function computeEzGridNumericStatistics<T>(
  table: Table<T>,
  gridData: T[],
): NumericStatistic[] {
  const rows = table.getFilteredRowModel().rows;
  if (rows.length === 0 || gridData.length === 0) return [];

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
}

export const formatFooterValue = (value: number) =>
  value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
