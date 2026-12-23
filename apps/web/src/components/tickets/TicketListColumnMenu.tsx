// Menu "Exibir colunas" da lista de chamados. Só recebe props: o estado aberto/fechado e as refs ficam
// na TicketList, que fecha o menu com Esc e com clique fora (issue 649, sem mudar comportamento).
import { EzGridColumnList } from '../ds/EzGridColumnList';
import { Columns3 } from 'lucide-react';
import {
  useId,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import type { ColumnDef } from './ticketListColumns';

export function TicketListColumnMenu({
  columnMenuRef,
  columnButtonRef,
  isColumnMenuOpen,
  setIsColumnMenuOpen,
  columns,
  visibility,
  onOrderChange,
  setColumnVisibility,
}: {
  columnMenuRef: RefObject<HTMLDivElement | null>;
  columnButtonRef: RefObject<HTMLButtonElement | null>;
  isColumnMenuOpen: boolean;
  setIsColumnMenuOpen: Dispatch<SetStateAction<boolean>>;
  columns: ColumnDef[];
  visibility: Record<string, boolean>;
  onOrderChange: (ids: string[]) => void;
  setColumnVisibility: ReturnType<
    typeof useUserScreenConfig
  >['setColumnVisibility'];
}) {
  const groupId = useId();
  return (
    <div
      ref={columnMenuRef}
      className="relative"
      onBlur={(event) => {
        // Uma reordenação também pode tirar o foco por um instante, sem destino.
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setIsColumnMenuOpen(false);
        }
      }}
    >
      <button
        ref={columnButtonRef}
        type="button"
        aria-controls={isColumnMenuOpen ? groupId : undefined}
        aria-expanded={isColumnMenuOpen}
        onClick={() => setIsColumnMenuOpen((prev) => !prev)}
        className="ez-focus ez-touch-target inline-flex items-center gap-2 max-sm:h-11 sm:h-[var(--control-height-compact)] rounded-control border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-700 hover:bg-gray-90"
      >
        <Columns3 aria-hidden="true" className="size-4" /> Exibir colunas
      </button>
      {isColumnMenuOpen && (
        <div
          id={groupId}
          role="group"
          aria-label="Colunas visíveis"
          className="absolute right-0 z-40 mt-1 max-h-[min(24rem,60dvh)] w-64 flex flex-col rounded-control border border-gray-200 bg-white p-2 shadow-popover"
        >
          <p className="px-1 pb-1 text-xs leading-4 text-gray-600">
            Clique no título para ordenar. Arraste a coluna para mover ou a
            borda para ajustar a largura.
          </p>
          <EzGridColumnList
            columns={columns}
            visibility={visibility}
            onOrderChange={onOrderChange}
            onVisibilityChange={setColumnVisibility}
          />
        </div>
      )}
    </div>
  );
}
