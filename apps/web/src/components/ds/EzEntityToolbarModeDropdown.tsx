import {
  LayoutGrid,
  FileText,
  SlidersHorizontal,
  Columns2,
} from 'lucide-react';
import { cn } from './utils';

interface EzEntityToolbarModeDropdownProps {
  viewMode: 'GRID' | 'FORM';
  onToggleViewMode: (mode: 'GRID' | 'FORM') => void;
  onOpenGridConfig?: () => void;
  onOpenFormConfig?: () => void;
  /** Fecha o menu depois de cada escolha; o estado de aberto/fechado fica na toolbar. */
  onClose: () => void;
}

/** Menu Dropdown de Modo (Modo Grade, Modo Formulário e as configurações do modo). */
export function EzEntityToolbarModeDropdown({
  viewMode,
  onToggleViewMode,
  onOpenGridConfig,
  onOpenFormConfig,
  onClose,
}: EzEntityToolbarModeDropdownProps) {
  return (
    <div
      data-testid="ez-toolbar-mode-dropdown"
      role="menu"
      className="absolute left-0 top-full mt-1 w-52 rounded-[8px] bg-surface border border-gray-200 shadow-lg py-1 z-50 text-[12px] max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:top-auto max-sm:mt-0 max-sm:w-auto"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleViewMode('GRID');
          onClose();
        }}
        className={cn(
          'flex items-center gap-2 w-full px-3 py-1.5 text-left transition-colors cursor-pointer',
          viewMode === 'GRID'
            ? 'bg-brand-50 text-brand-700 font-semibold'
            : 'text-gray-700 hover:bg-gray-100',
        )}
      >
        <LayoutGrid className="w-3.5 h-3.5 text-gray-500" />
        Modo Grade
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleViewMode('FORM');
          onClose();
        }}
        className={cn(
          'flex items-center gap-2 w-full px-3 py-1.5 text-left transition-colors cursor-pointer',
          viewMode === 'FORM'
            ? 'bg-brand-50 text-brand-700 font-semibold'
            : 'text-gray-700 hover:bg-gray-100',
        )}
      >
        <FileText className="w-3.5 h-3.5 text-gray-500" />
        Modo Formulário
      </button>

      {(onOpenGridConfig || onOpenFormConfig) && (
        <div className="border-t border-gray-100 my-1" />
      )}

      {onOpenGridConfig && (
        <button
          type="button"
          role="menuitem"
          data-testid="ez-toolbar-open-grid-config"
          onClick={() => {
            onOpenGridConfig();
            onClose();
          }}
          className="flex items-center gap-2 w-full px-3 py-1.5 text-left text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
          Configurar Grade...
        </button>
      )}

      {onOpenFormConfig && (
        <button
          type="button"
          role="menuitem"
          data-testid="ez-toolbar-open-form-config"
          onClick={() => {
            onOpenFormConfig();
            onClose();
          }}
          className="flex items-center gap-2 w-full px-3 py-1.5 text-left text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <Columns2 className="w-3.5 h-3.5 text-gray-500" />
          Configurar Formulário...
        </button>
      )}
    </div>
  );
}
