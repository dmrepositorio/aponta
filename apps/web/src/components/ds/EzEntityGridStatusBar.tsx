// Barra de status da grade: total ou filtradas, selecionadas, estatísticas e métricas da seleção
// (Sankhya datagrid-footer-rows-counter) (issue 678).
import type { Table } from '@tanstack/react-table';
import { BarChart3 } from 'lucide-react';
import {
  formatFooterValue,
  type computeEzGridSelectedMetrics,
} from './ezEntityGridCompute';
import type { NumericStatistic } from './EzGridStatisticsModal';
import type { EzGridLocalState } from './useEzGridLocalState';

export function EzEntityGridStatusBar<T>({
  table,
  dataLength,
  selectable,
  numericStatistics,
  setIsStatisticsModalOpen,
  selectedMetrics,
}: Pick<EzGridLocalState, 'setIsStatisticsModalOpen'> & {
  table: Table<T>;
  dataLength: number;
  selectable: boolean;
  numericStatistics: NumericStatistic[];
  selectedMetrics: ReturnType<typeof computeEzGridSelectedMetrics<T>>;
}) {
  return (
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
            ? `Filtradas: ${table.getFilteredRowModel().rows.length} de ${dataLength} linhas`
            : `Total: ${dataLength} linha${dataLength !== 1 ? 's' : ''}`}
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
  );
}
