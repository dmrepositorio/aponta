// Modal de estatísticas da grade do `EzEntityGrid` (issue 676: saiu do arquivo da grade sem mudar o texto).
import { createPortal } from 'react-dom';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import { BarChart3, X } from 'lucide-react';

/* =========================================================================
   4. GRID STATISTICS MODAL (Sankhya GridStatistics Parity)
   ========================================================================= */
export interface NumericStatistic {
  columnName: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

interface EzGridStatisticsModalProps {
  statistics: NumericStatistic[];
  onClose: () => void;
}

export function EzGridStatisticsModal({
  statistics,
  onClose,
}: EzGridStatisticsModalProps) {
  useEscapeLayer(onClose);

  if (typeof document === 'undefined') return null;

  const formatNumber = (v: number) =>
    v.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Estatísticas da Grade"
        data-testid="ez-grid-statistics-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-surface rounded-[12px] shadow-2xl border border-gray-200 overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-brand-600" />
            <h3 className="text-[14px] font-semibold text-gray-800">
              Estatísticas da Grade
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar estatísticas"
            className="text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[60vh] overflow-y-auto">
          {statistics.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-[13px]">
              Nenhuma coluna numérica disponível para cálculo de estatísticas.
            </div>
          ) : (
            <div className="border border-gray-200 rounded-[8px] overflow-hidden">
              <table className="w-full text-left text-[12px] border-collapse">
                <thead className="bg-gray-100 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="px-3.5 py-2">Coluna</th>
                    <th className="px-3 py-2 text-right">Ocorrências</th>
                    <th className="px-3 py-2 text-right">Soma</th>
                    <th className="px-3 py-2 text-right">Média</th>
                    <th className="px-3 py-2 text-right">Mínimo</th>
                    <th className="px-3 py-2 text-right">Máximo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {statistics.map((s) => (
                    <tr
                      key={s.columnName}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-3.5 py-2 font-medium text-gray-900">
                        {s.columnName}
                      </td>
                      <td className="px-3 py-2 text-right text-gray-600">
                        {s.count}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-gray-900">
                        {formatNumber(s.sum)}
                      </td>
                      <td className="px-3 py-2 text-right text-gray-600">
                        {formatNumber(s.avg)}
                      </td>
                      <td className="px-3 py-2 text-right text-gray-600">
                        {formatNumber(s.min)}
                      </td>
                      <td className="px-3 py-2 text-right text-gray-600">
                        {formatNumber(s.max)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-gray-200 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-[12px] font-medium text-gray-700 bg-surface border border-gray-300 rounded-[6px] hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
