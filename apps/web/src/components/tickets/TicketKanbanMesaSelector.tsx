// Seletor de Mesa do Kanban (issue 668).
import { EzSelect } from '../ds';
import { cn } from '../ds/utils';
import type { ServiceDesk } from './ticketKanbanCommon';

// Seletor em contorno (DMTE-527 AC-04): fundo branco, borda brand-500, texto e seta
// brand-700, hover claro e o anel de foco do próprio EzSelect. O EzSelect não expõe
// className do controle interno, então as variantes descendentes pintam a caixa (o div
// que contém o combobox), o texto e a seta só neste seletor; a altura segue a barra.
export function TicketKanbanMesaSelector({
  selectedDeskId,
  setSelectedDeskId,
  serviceDesks,
}: {
  selectedDeskId: string;
  setSelectedDeskId: (deskId: string) => void;
  serviceDesks: ServiceDesk[];
}) {
  return (
    <div
      className={cn(
        'w-full sm:w-auto sm:max-w-xs',
        '[&_div:has(>[role=combobox])]:max-sm:h-11 [&_div:has(>[role=combobox])]:sm:h-[var(--control-height-toolbar)]',
        '[&_div:has(>[role=combobox])]:border-brand-500 [&_div:has(>[role=combobox])]:hover:border-brand-700 [&_div:has(>[role=combobox])]:hover:bg-brand-50',
        '[&_[role=combobox]]:text-brand-700 [&_[role=combobox]_svg]:text-brand-700',
      )}
    >
      <label htmlFor="kanban-mesa-select" className="sr-only">
        Mesa
      </label>
      <EzSelect
        id="kanban-mesa-select"
        aria-label="Mesa"
        data-testid="kanban-mesa-select"
        value={selectedDeskId}
        onChange={(e) => setSelectedDeskId(e.target.value)}
      >
        <option value="">Mesa: Todas</option>
        {serviceDesks.map((desk) => (
          <option key={desk.id} value={desk.id}>
            Mesa: {desk.name}
          </option>
        ))}
      </EzSelect>
    </div>
  );
}
