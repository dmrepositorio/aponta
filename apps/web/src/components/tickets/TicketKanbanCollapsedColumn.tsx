// Coluna recolhida do quadro Kanban (issue 668; era o `CollapsedColumn`).
import type { CSSProperties, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { DroppableProvidedProps } from '@hello-pangea/dnd';
import { EzTag } from '../ds';

/** TiFlux parity: a collapsed column shrinks to a thin strip (no ticket
 * list), with its label rotated vertically and a chevron to re-expand. It
 * still renders the Droppable's ref/props (required by @hello-pangea/dnd
 * even while `isDropDisabled`) but never accepts a drop while collapsed.
 * DMTE-527: a faixa inteira é o botão de expandir (alvo de 48 px de largura) e,
 * a partir de `lg`, fica fixa na borda direita do quadro (`right` em px vem de
 * `--strip-right`, para as faixas não se sobreporem). */
export function TicketKanbanCollapsedColumn({
  label,
  count,
  right,
  onExpand,
  droppableRef,
  droppableProps,
  placeholder,
}: {
  label: string;
  count: number;
  right: number;
  onExpand: () => void;
  droppableRef: (element: HTMLElement | null) => void;
  droppableProps: DroppableProvidedProps;
  placeholder: ReactNode;
}) {
  return (
    <div
      ref={droppableRef}
      {...droppableProps}
      style={{ '--strip-right': `${right}px` } as CSSProperties}
      className="group relative flex max-[721px]:min-h-11 max-[721px]:w-full max-[721px]:flex-row min-h-[500px] w-12 shrink-0 flex-col items-center gap-2 self-stretch rounded-lg border border-gray-200 bg-gray-80 p-2 lg:sticky lg:right-[var(--strip-right)]"
    >
      <button
        type="button"
        onClick={onExpand}
        aria-label={`Expandir coluna ${label}`}
        title="Expandir coluna"
        data-testid="expand-column"
        className="absolute inset-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      />
      <ChevronRight
        className="pointer-events-none h-3.5 w-3.5 text-gray-400 group-hover:text-gray-700"
        aria-hidden="true"
      />
      <EzTag
        label={String(count)}
        variant="gray"
        className="pointer-events-none !px-1.5 !py-0.5"
      />
      <span className="pointer-events-none min-[721px]:[writing-mode:vertical-rl] min-[721px]:rotate-180 text-xs font-semibold text-gray-900 py-1 min-[721px]:whitespace-nowrap [overflow-wrap:anywhere]">
        {label}
      </span>
      {placeholder}
    </div>
  );
}
