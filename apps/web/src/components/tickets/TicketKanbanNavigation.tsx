import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { EzModal, EzTextInput } from '../ds';
import { searchKey } from '../ds/utils';

// Compartilha o mesmo ponto de corte do seletor sem um listener por cartão.
const MobileKanban = createContext(false);
export const useMobileKanban = () => useContext(MobileKanban);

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
  const desktop = useMediaQuery('(min-width: 1024px)');
  const summaryId = useId();
  const folded = columns.filter((c) => collapsed.includes(c.id));
  const summary = collapsedSummary(folded);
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
  const visible =
    narrow && current
      ? [current]
      : desktop
        ? columns.filter((c) => !collapsed.includes(c.id))
        : columns;
  function jump(column: T) {
    if (collapsed.includes(column.id)) expand?.(column.id, true);
    setSelected(column.id);
    setOpen(false);
    if (!narrow) {
      // A expansão da faixa muda a posição horizontal. Meça depois do novo layout.
      requestAnimationFrame(() => {
        const board =
          area.current?.querySelector<HTMLElement>('.kanban-scroll');
        const target = Array.from(
          board?.querySelectorAll<HTMLElement>('[data-column-id]') ?? [],
        ).find((el) => el.dataset.columnId === column.id);
        if (!board || !target) return;
        board.scrollLeft +=
          target.getBoundingClientRect().left -
          board.getBoundingClientRect().left;
        // O fechamento do diálogo devolve o foco ao seletor. Só ao confirmar
        // no desktop a próxima tabulação deve começar na coluna escolhida.
        if (desktop) target.querySelector('h3')?.focus();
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
              aria-describedby={
                desktop && folded.length ? summaryId : undefined
              }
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
                  {desktop && folded.length ? (
                    <span id={summaryId} className="truncate">
                      {summary}
                    </span>
                  ) : (
                    <span>
                      {columns.length}{' '}
                      {columns.length === 1 ? 'coluna' : 'colunas'}
                    </span>
                  )}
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
      <div ref={area}>
        <MobileKanban.Provider value={narrow}>
          {children(visible)}
        </MobileKanban.Provider>
      </div>
      <EzModal
        isOpen={open}
        title="Escolher coluna"
        maxWidth="sm"
        onClose={() => setOpen(false)}
      >
        <ColumnChoices
          columns={columns}
          active={narrow ? current : undefined}
          desktop={desktop}
          collapsed={collapsed}
          jump={jump}
          onClose={() => setOpen(false)}
        />
      </EzModal>
    </div>
  );
}

function ColumnChoices<T extends Column>({
  columns,
  active,
  desktop,
  collapsed,
  jump,
  onClose,
}: {
  columns: T[];
  active?: T;
  desktop: boolean;
  collapsed: string[];
  jump: (column: T) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matches =
    desktop && query.trim()
      ? columns.filter((c) =>
          searchKey(c.label).includes(searchKey(query.trim())),
        )
      : columns;
  return (
    <>
      {' '}
      {desktop && (
        <div className="mb-3">
          <EzTextInput
            type="search"
            autoFocus
            aria-label="Buscar coluna"
            placeholder="Buscar coluna"
            leftIcon={<Search size={16} aria-hidden="true" />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                onClose();
              }
            }}
          />
        </div>
      )}
      <div className="space-y-1">
        {!matches.length && (
          <p role="status" className="py-3 text-sm text-gray-600">
            Nenhuma coluna encontrada
          </p>
        )}
        {matches.map((column) => (
          <button
            key={column.id}
            type="button"
            onClick={() => jump(column)}
            aria-current={column === active ? 'true' : undefined}
            className="ez-focus flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-2 text-left hover:bg-gray-90 aria-current:bg-brand-50 aria-current:text-brand-800"
          >
            <span className="[overflow-wrap:anywhere]">{column.label}</span>
            {collapsed.includes(column.id) && (
              <span className="ml-auto text-xs text-gray-600">Recolhida</span>
            )}
            <span
              className={
                'rounded-control px-2 text-xs tabular-nums ' +
                (desktop && column.tickets.length
                  ? 'bg-brand-100 text-brand-800 font-semibold'
                  : 'bg-gray-90')
              }
            >
              {column.tickets.length}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

function collapsedSummary(folded: Column[]) {
  const ticketCount = folded.reduce((count, c) => count + c.tickets.length, 0);
  return (
    folded.length +
    (folded.length === 1 ? ' recolhida' : ' recolhidas') +
    ' · ' +
    ticketCount +
    (ticketCount === 1 ? ' chamado' : ' chamados')
  );
}
