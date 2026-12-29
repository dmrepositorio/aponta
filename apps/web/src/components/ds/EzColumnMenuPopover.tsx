// Menu do cabeçalho da coluna do `EzEntityGrid` (issue 676: saiu do arquivo da grade sem mudar o texto).
import { createPortal } from 'react-dom';
import { useGridPopover } from './useGridPopover';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import {
  ArrowDown,
  ArrowUp,
  EyeOff,
  Filter,
  Pin,
  PinOff,
  Rows,
  Settings,
} from 'lucide-react';
import { cn } from './utils';

/* =========================================================================
   2. COLUMN MENU POPOVER (Sankhya getMainMenuItems Parity)
   ========================================================================= */
interface EzColumnMenuPopoverProps {
  triggerElement: HTMLElement | null | undefined;
  columnTitle: string;
  canSort: boolean;
  sortDirection: false | 'asc' | 'desc';
  canFilter: boolean;
  isPinned: false | 'left' | 'right';
  isGrouped: boolean;
  onSortAsc: () => void;
  onSortDesc: () => void;
  onOpenFilter: () => void;
  onTogglePin: () => void;
  onToggleGroup?: () => void;
  onHideColumn?: () => void;
  onOpenColumnConfig?: () => void;
  onClose: () => void;
}

export function EzColumnMenuPopover({
  triggerElement,
  columnTitle,
  canSort,
  sortDirection,
  canFilter,
  isPinned,
  isGrouped,
  onSortAsc,
  onSortDesc,
  onOpenFilter,
  onTogglePin,
  onToggleGroup,
  onHideColumn,
  onOpenColumnConfig,
  onClose: dismiss,
}: EzColumnMenuPopoverProps) {
  const {
    ref,
    onKeyDown,
    close: onClose,
  } = useGridPopover(triggerElement, dismiss, 'menu');
  useEscapeLayer(onClose);
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      role="menu"
      aria-label={`Opções da coluna ${columnTitle}`}
      data-testid="ez-grid-column-menu-popover"
      className="fixed overflow-y-auto overscroll-contain [&>*]:shrink-0 w-52 bg-surface rounded-[10px] shadow-2xl border border-gray-200 z-[9999] p-1 flex flex-col gap-0.5 text-left font-normal select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-2.5 py-1 text-[11px] font-semibold text-gray-600 uppercase tracking-wider border-b border-gray-100">
        {columnTitle}
      </div>

      {canSort && (
        <>
          <button
            role="menuitem"
            tabIndex={-1}
            type="button"
            data-testid="ez-grid-column-menu-sort-asc"
            onClick={() => {
              onSortAsc();
              onClose();
            }}
            className={cn(
              'ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left',
              sortDirection === 'asc' &&
                'font-semibold text-brand-700 bg-brand-50',
            )}
          >
            <ArrowUp className="w-3.5 h-3.5 text-brand-600" />
            Ordenar Ascendente
          </button>
          <button
            role="menuitem"
            tabIndex={-1}
            type="button"
            data-testid="ez-grid-column-menu-sort-desc"
            onClick={() => {
              onSortDesc();
              onClose();
            }}
            className={cn(
              'ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left',
              sortDirection === 'desc' &&
                'font-semibold text-red-700 bg-red-50',
            )}
          >
            <ArrowDown className="w-3.5 h-3.5 text-red-600" />
            Ordenar Descendente
          </button>
        </>
      )}

      {canFilter && (
        <button
          role="menuitem"
          tabIndex={-1}
          type="button"
          data-testid="ez-grid-column-menu-filter"
          onClick={() => {
            onOpenFilter();
            onClose();
          }}
          className="ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left border-t border-gray-100"
        >
          <Filter className="w-3.5 h-3.5 text-gray-600" />
          Filtrar...
        </button>
      )}

      <button
        role="menuitem"
        tabIndex={-1}
        type="button"
        data-testid="ez-grid-column-menu-pin"
        onClick={() => {
          onTogglePin();
          onClose();
        }}
        className="ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
      >
        {isPinned ? (
          <>
            <PinOff className="w-3.5 h-3.5 text-gray-600" />
            Desafixar Coluna
          </>
        ) : (
          <>
            <Pin className="w-3.5 h-3.5 text-gray-600" />
            Fixar à Esquerda
          </>
        )}
      </button>

      {onToggleGroup && (
        <button
          role="menuitem"
          tabIndex={-1}
          type="button"
          data-testid="ez-grid-column-menu-group"
          onClick={() => {
            onToggleGroup();
            onClose();
          }}
          className="ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
        >
          <Rows className="w-3.5 h-3.5 text-gray-600" />
          {isGrouped ? 'Desagrupar' : 'Agrupar por este campo'}
        </button>
      )}

      {onHideColumn && (
        <button
          role="menuitem"
          tabIndex={-1}
          type="button"
          data-testid="ez-grid-column-menu-hide"
          onClick={() => {
            onHideColumn();
            onClose();
          }}
          className="ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left border-t border-gray-100"
        >
          <EyeOff className="w-3.5 h-3.5 text-gray-600" />
          Ocultar esta Coluna
        </button>
      )}

      {onOpenColumnConfig && (
        <button
          role="menuitem"
          tabIndex={-1}
          type="button"
          data-testid="ez-grid-column-menu-configure"
          onClick={() => {
            onOpenColumnConfig();
            onClose();
          }}
          className="ez-focus ez-touch-target flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left"
        >
          <Settings className="w-3.5 h-3.5 text-gray-600" />
          Configurar Colunas...
        </button>
      )}
    </div>,
    document.body,
  );
}
