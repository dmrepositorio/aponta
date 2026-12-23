// Link "Abrir novo chamado" no pé de cada coluna aberta (issue 668; era o `NewTicketButton`).
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';

/** TiFlux parity: a quick-add link at the bottom of each (expanded) Kanban
 * column — same destination as the Grid toolbar's "+" action. */
export function TicketKanbanNewTicketButton() {
  return (
    <Link
      to="/tickets/new"
      className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 py-2 text-[12px] font-medium text-gray-600 hover:border-brand-400 hover:text-brand-700 hover:bg-brand-50 transition-colors"
    >
      <Plus className="w-3.5 h-3.5" />
      Abrir novo chamado
    </Link>
  );
}
