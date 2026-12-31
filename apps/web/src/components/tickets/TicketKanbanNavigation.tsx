import { useId, useRef, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  SlidersHorizontal,
} from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { EzModal } from '../ds';

interface Column {
  id: string;
  label: string;
  tickets: readonly unknown[];
}

export function TicketKanbanControls({
  desk,
  children,
}: {
  desk: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
      <div className="w-full min-w-0 max-[721px]:flex-1 min-[721px]:w-auto">
        {desk}
      </div>
      <button
        className="ez-focus flex size-11 shrink-0 items-center justify-center rounded-control border border-gray-200 bg-surface text-gray-700 min-[721px]:hidden"
        type="button"
        aria-label="Opções do quadro"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
      </button>
      <div
        id={id}
        className={`flex flex-wrap items-center gap-3 max-[721px]:w-full ${expanded ? '' : 'max-[721px]:hidden'}`}
      >
        {children}
      </div>
    </div>
  );
}

export function TicketKanbanNavigation<T extends Column>({
  columns,
  collapsed = [],
  expand,
  toolbar,
  children,
}: {
  columns: T[];
  collapsed?: string[];
  expand?: (id: string, collapsed: boolean) => void;
  toolbar: ReactNode;
  children: (visible: T[]) => ReactNode;
}) {
  const narrow = useMediaQuery('(max-width: 720px)');
  const area = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string>();
  const [open, setOpen] = useState(false);
  const chosen = columns.find((c) => c.id === selected);
  const current =
    chosen ??
    columns.find((c) => c.tickets.length && !collapsed.includes(c.id)) ??
    columns.find((c) => !collapsed.includes(c.id)) ??
    columns[0];
  const index = columns.indexOf(current);
  function jump(column: T) {
    if (collapsed.includes(column.id)) expand?.(column.id, true);
    setSelected(column.id);
    setOpen(false);
    if (!narrow) {
      const position = columns.indexOf(column);
      // A expansão da faixa muda a posição horizontal. Meça depois do novo layout.
      requestAnimationFrame(() => {
        const board =
          area.current?.querySelector<HTMLElement>('.kanban-scroll');
        const target = board?.children[position];
        if (board && target)
          board.scrollLeft +=
            target.getBoundingClientRect().left -
            board.getBoundingClientRect().left;
      });
    }
  }
  const control =
    'ez-focus inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border border-gray-200 bg-surface px-2 text-[13px] font-medium text-gray-700 hover:bg-gray-90 disabled:opacity-40 min-[721px]:h-[var(--control-height-toolbar)]';
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2 max-[721px]:flex-col max-[721px]:items-stretch">
        {toolbar}
        {current && (
          <nav
            aria-label="Colunas do quadro"
            className="flex min-w-0 items-center gap-2"
          >
            {narrow && (
              <button
                className={control}
                type="button"
                aria-label="Coluna anterior"
                disabled={!index}
                onClick={() => jump(columns[index - 1])}
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <button
              type="button"
              aria-label="Escolher coluna"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className={control + ' min-w-0 flex-1'}
            >
              {narrow ? (
                <>
                  <span className="mr-auto truncate">
                    {current.label} · {current.tickets.length}
                  </span>
                  <small className="text-xs text-gray-600">
                    {index + 1}/{columns.length}
                  </small>
                </>
              ) : (
                <>
                  <Columns3 size={16} />
                  {columns.length} {columns.length === 1 ? 'coluna' : 'colunas'}
                </>
              )}
              <ChevronDown size={15} className="shrink-0" />
            </button>
            {narrow && (
              <button
                className={control}
                type="button"
                aria-label="Próxima coluna"
                disabled={index === columns.length - 1}
                onClick={() => jump(columns[index + 1])}
              >
                <ChevronRight size={18} />
              </button>
            )}
          </nav>
        )}
      </div>
      <div ref={area}>{children(narrow && current ? [current] : columns)}</div>
      <EzModal
        isOpen={open}
        title="Escolher coluna"
        maxWidth="sm"
        onClose={() => setOpen(false)}
      >
        <div className="space-y-1">
          {columns.map((column) => (
            <button
              key={column.id}
              type="button"
              onClick={() => jump(column)}
              aria-current={narrow && column === current ? 'true' : undefined}
              className="ez-focus flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-2 text-left hover:bg-gray-90 aria-current:bg-brand-50 aria-current:text-brand-800"
            >
              <span className="[overflow-wrap:anywhere]">{column.label}</span>
              {collapsed.includes(column.id) && (
                <span className="ml-auto text-xs text-gray-600">Recolhida</span>
              )}
              <span className="rounded-control bg-gray-90 px-2 text-xs tabular-nums">
                {column.tickets.length}
              </span>
            </button>
          ))}
        </div>
      </EzModal>
    </div>
  );
}
