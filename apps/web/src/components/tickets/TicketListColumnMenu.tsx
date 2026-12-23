// Menu "Exibir colunas" da lista de chamados. Só recebe props: o estado aberto/fechado e as refs ficam
// na TicketList, que fecha o menu com Esc e com clique fora (issue 649, sem mudar comportamento).
import { Columns3 } from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type {
  UserScreenConfig,
  useUserScreenConfig,
} from '../../hooks/useUserScreenConfig';
import type { ColumnDef } from './ticketListColumns';

export function TicketListColumnMenu({
  columnMenuRef,
  columnButtonRef,
  isColumnMenuOpen,
  setIsColumnMenuOpen,
  columns,
  config,
  setColumnVisibility,
}: {
  columnMenuRef: RefObject<HTMLDivElement | null>;
  columnButtonRef: RefObject<HTMLButtonElement | null>;
  isColumnMenuOpen: boolean;
  setIsColumnMenuOpen: Dispatch<SetStateAction<boolean>>;
  columns: ColumnDef[];
  config: UserScreenConfig;
  setColumnVisibility: ReturnType<
    typeof useUserScreenConfig
  >['setColumnVisibility'];
}) {
  return (
    <div ref={columnMenuRef} className="relative">
      <button
        ref={columnButtonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={isColumnMenuOpen}
        onClick={() => setIsColumnMenuOpen((prev) => !prev)}
        className="ez-focus ez-touch-target inline-flex items-center gap-2 max-sm:h-11 sm:h-[var(--control-height-compact)] rounded-control border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-700 hover:bg-gray-90"
      >
        <Columns3 aria-hidden="true" className="size-4" /> Exibir colunas
      </button>
      {isColumnMenuOpen && (
        <div
          role="group"
          aria-label="Colunas visíveis"
          className="absolute right-0 z-40 mt-1 max-h-[min(24rem,60dvh)] w-56 overflow-y-auto overscroll-contain rounded-control border border-gray-200 bg-white p-2 shadow-popover"
        >
          <p className="mb-1 border-b border-gray-200 px-1 pb-2 text-xs leading-4 text-gray-600">
            Clique no título para ordenar. Arraste o cabeçalho para mover a
            coluna ou a borda para ajustar a largura.
          </p>
          {columns.map((col) => (
            <label
              key={col.id}
              className="flex items-center gap-2 px-1 py-1 text-[13px]"
            >
              <input
                type="checkbox"
                checked={config.grid.columnVisibility[col.id] !== false}
                onChange={(e) =>
                  setColumnVisibility((prev) => ({
                    ...prev,
                    [col.id]: e.target.checked,
                  }))
                }
              />
              {col.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
