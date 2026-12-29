// Filtro de coluna estilo Excel, com abas do `EzEntityGrid` (issue 676: saiu do arquivo da grade sem mudar o texto).
import { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGridPopover } from './useGridPopover';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import { Search, X } from 'lucide-react';
import { cn, searchKey } from './utils';

/* =========================================================================
   1. EXCEL-STYLE COLUMN FILTER POPOVER (Sankhya Parity with Tabs)
   ========================================================================= */
interface EzColumnFilterPopoverProps {
  triggerElement: HTMLElement | null | undefined;
  columnTitle: string;
  uniqueValues: { value: string; count: number; label?: string }[];
  loading?: boolean;
  loadError?: string;
  validateSelection?: (values: string[]) => string | undefined;
  currentFilter: string[] | undefined;
  onApply: (selectedValues: string[] | undefined) => void;
  onClose: () => void;
}

export function EzColumnFilterPopover({
  triggerElement,
  columnTitle,
  uniqueValues,
  currentFilter,
  onApply,
  loading,
  loadError,
  validateSelection,
  onClose: dismiss,
}: EzColumnFilterPopoverProps) {
  const allValues = useMemo(
    () => uniqueValues.map((v) => v.value),
    [uniqueValues],
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(currentFilter !== undefined ? currentFilter : allValues),
  );
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'filtered'>('all');
  const {
    ref,
    onKeyDown,
    close: onClose,
  } = useGridPopover(triggerElement, dismiss, 'filter');
  useEscapeLayer(onClose);
  const allId = useId();
  const visibleValues = useMemo(() => {
    let list = uniqueValues;
    if (activeTab === 'filtered') {
      list = list.filter((v) => selected.has(v.value));
    }
    if (!search.trim()) return list;
    const lower = searchKey(search.trim());
    return list.filter((v) => searchKey(v.label ?? v.value).includes(lower));
  }, [uniqueValues, activeTab, selected, search]);

  const isAllVisibleSelected =
    visibleValues.length > 0 &&
    visibleValues.every((v) => selected.has(v.value));

  const toggleSelectAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        visibleValues.forEach((v) => next.delete(v.value));
      } else {
        visibleValues.forEach((v) => next.add(v.value));
      }
      return next;
    });
  };

  const toggleItem = (val: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  };

  const invalid = validateSelection?.(Array.from(selected));
  const handleApply = () => {
    if (!validateSelection && selected.size === allValues.length) {
      onApply(undefined);
    } else {
      onApply(Array.from(selected));
    }
    onClose();
  };

  const handleClear = () => {
    onApply(undefined);
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      role="dialog"
      aria-label={`Filtrar ${columnTitle}`}
      data-testid="ez-grid-column-filter-popover"
      className="fixed overflow-y-auto overscroll-contain [&>*]:shrink-0 w-72 bg-surface rounded-[10px] shadow-2xl border border-gray-200 z-[9999] p-3 flex flex-col gap-2.5 text-left font-normal select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
        <span className="text-[12px] font-semibold text-gray-800 truncate">
          Filtro: {columnTitle}
        </span>
        <button
          type="button"
          aria-label="Fechar filtro"
          onClick={onClose}
          className="ez-touch-target ez-focus grid place-items-center text-gray-600 hover:text-gray-900 p-0.5 rounded hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs: Todos | Filtrados [QTD] (Sankhya filtermodal.tpl.html parity) */}
      <div className="flex border-b border-gray-200 text-[12px]">
        <button
          type="button"
          aria-pressed={activeTab === 'all'}
          data-testid="ez-grid-filter-tab-all"
          onClick={() => setActiveTab('all')}
          className={cn(
            'ez-focus ez-touch-target flex-1 py-1 text-center font-medium border-b-2 transition-colors cursor-pointer',
            activeTab === 'all'
              ? 'border-brand-600 text-brand-700 font-semibold'
              : 'border-transparent text-gray-600 hover:text-gray-700',
          )}
        >
          Todos
        </button>
        <button
          type="button"
          aria-pressed={activeTab === 'filtered'}
          data-testid="ez-grid-filter-tab-filtered"
          onClick={() => setActiveTab('filtered')}
          className={cn(
            'ez-focus ez-touch-target flex-1 py-1 text-center font-medium border-b-2 transition-colors cursor-pointer',
            activeTab === 'filtered'
              ? 'border-brand-600 text-brand-700 font-semibold'
              : 'border-transparent text-gray-600 hover:text-gray-700',
          )}
        >
          {validateSelection ? 'Selecionados' : 'Filtrados'} ({selected.size})
        </button>
      </div>

      <div className="relative">
        <input
          type="text"
          data-escape-close-empty="true"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar..."
          aria-label="Pesquisar valores"
          data-testid="ez-grid-column-filter-search"
          className="ez-touch-target w-full text-[12px] px-2.5 py-1.5 pl-7 bg-gray-50 border border-gray-200 rounded-[6px] focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        <Search className="w-3.5 h-3.5 text-gray-600 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      <div className="flex items-center gap-2 px-1 text-[12px] text-gray-600">
        <input
          type="checkbox"
          id={allId}
          checked={isAllVisibleSelected}
          onChange={toggleSelectAll}
          data-testid="ez-grid-column-filter-select-all"
          className="w-3.5 h-3.5 rounded border-gray-300 text-brand-600 accent-brand-600 focus:ring-brand-500 cursor-pointer"
        />
        <label
          htmlFor={allId}
          className="ez-touch-target flex items-center cursor-pointer font-medium"
        >
          (Selecionar tudo)
        </label>
      </div>

      <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1 text-[12px] border-y border-gray-100 py-1.5">
        {loading ? (
          <p role="status">Carregando valores…</p>
        ) : loadError ? (
          <p role="alert">{loadError}</p>
        ) : visibleValues.length === 0 ? (
          <div className="text-gray-600 text-center py-2 text-[12px]">
            Nenhum valor encontrado
          </div>
        ) : (
          visibleValues.map((item) => (
            <label
              key={item.value}
              className="ez-touch-target flex items-center justify-between gap-2 px-1 py-1 rounded hover:bg-gray-50 cursor-pointer"
            >
              <div className="flex items-center gap-2 truncate">
                <input
                  type="checkbox"
                  checked={selected.has(item.value)}
                  onChange={() => toggleItem(item.value)}
                  data-testid={`ez-grid-column-filter-item-${item.value}`}
                  className="w-3.5 h-3.5 rounded border-gray-300 text-brand-600 accent-brand-600 focus:ring-brand-500 cursor-pointer"
                />
                <span
                  className="truncate text-gray-700"
                  title={item.label ?? item.value}
                >
                  {item.label ?? item.value}
                </span>
              </div>
              <span className="text-gray-600 text-[11px] shrink-0">
                ({item.count})
              </span>
            </label>
          ))
        )}
      </div>

      {invalid && !loading && !loadError && (
        <p role="status" className="text-xs text-gray-700">
          {invalid}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
        <button
          type="button"
          onClick={handleClear}
          data-testid="ez-grid-column-filter-clear"
          className="ez-touch-target ez-focus text-[12px] text-gray-600 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100 transition-colors cursor-pointer"
        >
          Limpar
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="ez-touch-target ez-focus text-[12px] text-gray-600 hover:text-gray-900 px-2.5 py-1 rounded border border-gray-200 hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={Boolean(loading || loadError || invalid)}
            onClick={handleApply}
            data-testid="ez-grid-column-filter-apply"
            className="ez-touch-target ez-focus text-[12px] text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1 rounded-[6px] font-medium shadow-sm transition-colors cursor-pointer"
          >
            Aplicar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
