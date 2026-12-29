// Quadro de espera enquanto os chamados ou a preferência carregam (issue 668).
import { statusLabels } from './TicketCard';
import { EzSpinner } from '../ds';
import {
  KANBAN_BOARD_CLASS,
  KANBAN_COLUMN_CLASS,
  statusColumns,
} from './ticketKanbanCommon';

export function TicketKanbanLoadingBoard() {
  return (
    <div data-testid="kanban-board" className={KANBAN_BOARD_CLASS}>
      {statusColumns.map((col) => (
        <div
          key={col}
          className={`${KANBAN_COLUMN_CLASS} space-y-4 rounded-lg border border-gray-100 bg-gray-80 p-4`}
        >
          <h3 className="text-sm font-semibold text-gray-600">
            {statusLabels[col]}
          </h3>
          <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-gray-200 bg-surface">
            <EzSpinner label={col === 'OPEN' ? 'Carregando...' : undefined} />
          </div>
        </div>
      ))}
    </div>
  );
}
