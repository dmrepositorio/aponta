// Configurador de colunas da grade do `EzEntityGrid` (issue 676: saiu do arquivo da grade sem mudar o texto).
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import { Eye, EyeOff, RotateCcw, Search, X } from 'lucide-react';

/* =========================================================================
   5. COLUMN CONFIGURATOR MODAL (Sankhya GridConfig Parity)
   ========================================================================= */
interface EzGridColumnConfigModalProps {
  columns: { id: string; label: string; isVisible: boolean }[];
  onToggleColumn: (columnId: string) => void;
  onRestoreDefaults: () => void;
  onClose: () => void;
}

export function EzGridColumnConfigModal({
  columns,
  onToggleColumn,
  onRestoreDefaults,
  onClose,
}: EzGridColumnConfigModalProps) {
  const [searchTerm, setSearchTerm] = useState('');

  useEscapeLayer(onClose);

  const visibleColumns = useMemo(() => {
    if (!searchTerm.trim()) return columns;
    const term = searchTerm.toLowerCase();
    return columns.filter((c) => c.label.toLowerCase().includes(term));
  }, [columns, searchTerm]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Configuração da Grade"
        data-testid="ez-grid-column-config-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-surface rounded-[12px] shadow-2xl border border-gray-200 overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-brand-600" />
            <h3 className="text-[14px] font-semibold text-gray-800">
              Configuração de Colunas
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configuração"
            className="text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar colunas..."
              data-testid="ez-grid-config-search-input"
              className="w-full text-[12px] px-3 py-1.5 pl-8 bg-gray-50 border border-gray-200 rounded-[6px] focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2 pointer-events-none" />
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1 border border-gray-200 rounded-[8px] p-2 bg-gray-50/50">
            {visibleColumns.map((c) => (
              <label
                key={c.id}
                className="flex items-center justify-between px-2.5 py-1.5 bg-surface rounded-[6px] border border-gray-100 hover:border-gray-200 cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={c.isVisible}
                    onChange={() => onToggleColumn(c.id)}
                    data-testid={`ez-grid-config-toggle-${c.id}`}
                    className="w-3.5 h-3.5 rounded border-gray-300 text-brand-600 accent-brand-600 focus:ring-brand-500 cursor-pointer"
                  />
                  <span className="text-[12px] text-gray-800 font-medium">
                    {c.label}
                  </span>
                </div>
                {c.isVisible ? (
                  <Eye className="w-3.5 h-3.5 text-brand-600" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-gray-400" />
                )}
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-gray-200 bg-gray-50">
          <button
            type="button"
            data-testid="ez-grid-config-restore-defaults"
            onClick={onRestoreDefaults}
            className="flex items-center gap-1.5 text-[12px] font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar Padrão
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-[12px] font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-[6px] shadow-sm transition-colors cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
