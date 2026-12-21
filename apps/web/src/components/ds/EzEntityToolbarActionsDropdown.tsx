import type { EzEntityToolbarAction } from './EzEntityToolbar';

interface EzEntityToolbarActionsDropdownProps {
  actions: EzEntityToolbarAction[];
  /** Fecha o menu depois de cada ação; o estado de aberto/fechado fica na toolbar. */
  onClose: () => void;
}

/** Menu dropdown do botão "Ações" (ações customizadas passadas pela tela). */
export function EzEntityToolbarActionsDropdown({
  actions,
  onClose,
}: EzEntityToolbarActionsDropdownProps) {
  return (
    <div
      data-testid="ez-toolbar-actions-dropdown"
      role="menu"
      className="absolute right-0 top-full mt-1 w-52 rounded-[8px] bg-surface border border-gray-200 shadow-lg py-1 z-50 text-[12px] max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:top-auto max-sm:mt-0 max-sm:w-auto"
    >
      {actions.length > 0 ? (
        actions.map((act, idx) => {
          const ActIcon = act.icon;
          return (
            <button
              key={idx}
              type="button"
              role="menuitem"
              onClick={() => {
                act.onClick();
                onClose();
              }}
              className="flex items-center gap-2 w-full px-3 py-1.5 text-left text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              {ActIcon && <ActIcon className="w-3.5 h-3.5 text-gray-500" />}
              {act.label}
            </button>
          );
        })
      ) : (
        <div className="px-3 py-2 text-gray-400 italic text-[11px]">
          Nenhuma ação disponível
        </div>
      )}
    </div>
  );
}
