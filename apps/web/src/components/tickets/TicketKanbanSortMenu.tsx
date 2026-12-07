// D6b "Ordenar": popover with one button per sortable field + Limpar (issue 668).
import { ArrowUpDown } from 'lucide-react';
import { SORT_FIELDS } from './ticketKanbanCommon';
import { TicketKanbanToolbarMenu } from './TicketKanbanToolbarMenu';

export function TicketKanbanSortMenu({
  openMenu,
  setSortMenuOpen,
  sortField,
  sortDir,
  handleSortFieldClick,
  setSortField,
}: {
  openMenu: 'sort' | 'config' | null;
  setSortMenuOpen: (open: boolean) => void;
  sortField: string | null;
  sortDir: 'asc' | 'desc';
  handleSortFieldClick: (field: string) => void;
  setSortField: (field: string | null) => void;
}) {
  return (
    <TicketKanbanToolbarMenu
      label="Ordenar"
      icon={<ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />}
      open={openMenu === 'sort'}
      onOpenChange={setSortMenuOpen}
    >
      <p className="px-1 pb-1 text-[12px] font-semibold text-gray-500">
        Ordenar os cards por
      </p>
      {SORT_FIELDS.map((field) => (
        <button
          key={field.id}
          type="button"
          onClick={() => handleSortFieldClick(field.id)}
          className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[13px] text-gray-700 hover:bg-gray-80"
        >
          {field.label}
          {sortField === field.id && (
            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
          )}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setSortField(null)}
        className="mt-1 w-full rounded-[6px] px-2 py-1.5 text-left text-[13px] text-gray-700 hover:bg-gray-80 hover:text-brand-700"
      >
        Limpar ordenação
      </button>
    </TicketKanbanToolbarMenu>
  );
}
