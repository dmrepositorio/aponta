// Menu do canto da grade do `EzEntityGrid` (issue 676: saiu do arquivo da grade sem mudar o texto).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import {
  BarChart3,
  Eye,
  Filter,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';

/* =========================================================================
   3. GRID CORNER MENU (Sankhya ag-grid-menu Parity)
   ========================================================================= */
interface EzGridCornerMenuProps {
  triggerElement: HTMLElement | null | undefined;
  density: 'compact' | 'comfortable';
  onToggleDensity: () => void;
  onClearAllFilters: () => void;
  onOpenColumnConfig: () => void;
  onOpenStatistics: () => void;
  columnsList: { id: string; label: string }[];
  onSelectColumn: (columnId: string) => void;
  onClose: () => void;
}

export function EzGridCornerMenuPopover({
  triggerElement,
  density,
  onToggleDensity,
  onClearAllFilters,
  onOpenColumnConfig,
  onOpenStatistics,
  columnsList,
  onSelectColumn,
  onClose,
}: EzGridCornerMenuProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  useEscapeLayer(onClose);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [searchTerm, setSearchTerm] = useState('');

  useLayoutEffect(() => {
    if (triggerElement) {
      const rect = triggerElement.getBoundingClientRect();
      const popoverWidth = 240;
      let left = rect.right - popoverWidth;
      if (typeof window !== 'undefined') {
        if (left < 8) left = 8;
        if (left + popoverWidth > window.innerWidth - 8) {
          left = Math.max(8, window.innerWidth - popoverWidth - 8);
        }
      }
      setCoords({
        top: rect.bottom + 6,
        left,
      });
    }
  }, [triggerElement]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        (!triggerElement || !triggerElement.contains(target))
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose, triggerElement]);

  const filteredColumns = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const term = searchTerm.toLowerCase();
    return columnsList.filter((c) => c.label.toLowerCase().includes(term));
  }, [columnsList, searchTerm]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="menu"
      aria-label="Menu de opções da grade"
      data-testid="ez-grid-corner-menu"
      style={
        coords
          ? {
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }
          : { position: 'fixed', top: '100px', left: '100px' }
      }
      className="w-60 bg-surface rounded-[10px] shadow-2xl border border-gray-200 z-[9999] p-2 flex flex-col gap-1 text-left font-normal select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-2 py-1 text-[11px] font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100 flex items-center justify-between">
        <span>Opções da Grade</span>
        <button
          type="button"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 rounded p-0.5"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Localizar Coluna (Sankhya findcolumn.tpl.html parity) */}
      <div className="relative my-1">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Localizar coluna..."
          data-testid="ez-grid-corner-find-column-input"
          className="w-full text-[12px] px-2.5 py-1 pl-7 bg-gray-50 border border-gray-200 rounded-[6px] focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2 top-2 pointer-events-none" />
        {filteredColumns.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 max-h-32 overflow-y-auto bg-surface border border-gray-200 rounded-[6px] shadow-lg z-50">
            {filteredColumns.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectColumn(c.id);
                  onClose();
                }}
                className="w-full text-left px-2.5 py-1.5 text-[12px] text-gray-700 hover:bg-gray-100 truncate cursor-pointer"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        data-testid="ez-grid-corner-toggle-density"
        onClick={() => {
          onToggleDensity();
          onClose();
        }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
        {density === 'compact'
          ? 'Modo Confortável (40px)'
          : 'Modo Compacto (20px)'}
      </button>

      <button
        type="button"
        data-testid="ez-grid-corner-clear-filters"
        onClick={() => {
          onClearAllFilters();
          onClose();
        }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
      >
        <Filter className="w-3.5 h-3.5 text-gray-500" />
        Limpar Todos os Filtros
      </button>

      <button
        type="button"
        data-testid="ez-grid-corner-configure-columns"
        onClick={() => {
          onOpenColumnConfig();
          onClose();
        }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
      >
        <Eye className="w-3.5 h-3.5 text-gray-500" />
        Configurar Colunas...
      </button>

      <button
        type="button"
        data-testid="ez-grid-corner-statistics"
        onClick={() => {
          onOpenStatistics();
          onClose();
        }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
      >
        <BarChart3 className="w-3.5 h-3.5 text-gray-500" />
        Estatísticas da Grade...
      </button>
    </div>,
    document.body,
  );
}
