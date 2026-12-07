// D6c "Configurações": Agrupar por + Exibir campos (quais campos opcionais o card mostra —
// Título/Número são fixos, ver KANBAN_FIELDS) (issue 668).
import { SlidersHorizontal } from 'lucide-react';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import { EzSelect } from '../ds';
import { KANBAN_FIELDS } from './ticketKanbanCommon';
import { TicketKanbanToolbarMenu } from './TicketKanbanToolbarMenu';

type KanbanScreenConfig = ReturnType<typeof useUserScreenConfig>;

export function TicketKanbanConfigMenu({
  openMenu,
  setConfigMenuOpen,
  groupBy,
  setGroupBy,
  kanbanConfig,
  setColumnVisibility,
}: {
  openMenu: 'sort' | 'config' | null;
  setConfigMenuOpen: (open: boolean) => void;
  groupBy: string;
  setGroupBy: KanbanScreenConfig['setGroupBy'];
  kanbanConfig: KanbanScreenConfig['config'];
  setColumnVisibility: KanbanScreenConfig['setColumnVisibility'];
}) {
  return (
    <TicketKanbanToolbarMenu
      label="Configurações"
      icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
      open={openMenu === 'config'}
      onOpenChange={setConfigMenuOpen}
    >
      <label
        htmlFor="kanban-group-by"
        className="px-1 text-[12px] font-semibold text-gray-500"
      >
        Agrupar por
      </label>
      <EzSelect
        id="kanban-group-by"
        aria-label="Agrupar por"
        variant="compact"
        className="mt-1"
        value={groupBy}
        onChange={(e) => setGroupBy(e.target.value)}
      >
        <option value="stage">Estágio</option>
        <option value="status">Status</option>
        <option value="agent">Responsável</option>
        <option value="priority">Prioridade</option>
      </EzSelect>

      <div className="mt-3 border-t border-gray-100 pt-2">
        <p className="px-1 text-[12px] font-semibold text-gray-500">
          Exibir campos
        </p>
        {KANBAN_FIELDS.map((field) => (
          <label
            key={field.id}
            className="flex items-center gap-2 px-1 py-1 text-[13px]"
          >
            <input
              type="checkbox"
              checked={kanbanConfig.grid.columnVisibility[field.id] !== false}
              onChange={(e) =>
                setColumnVisibility((prev) => ({
                  ...prev,
                  [field.id]: e.target.checked,
                }))
              }
            />
            {field.label}
          </label>
        ))}
      </div>
    </TicketKanbanToolbarMenu>
  );
}
