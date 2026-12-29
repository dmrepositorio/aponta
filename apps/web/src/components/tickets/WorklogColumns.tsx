import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { EzColumnResizeHandle } from '../ds/EzColumnResizeHandle';
import { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import type {
  WorklogOrderControls,
  WorklogSortField,
} from './ticketWorklogOrder';

type Column = {
  id: WorklogSortField | 'details' | 'travel' | 'actions';
  label: string;
  min: number;
};
const columns: Column[] = [
  { id: 'details', label: 'Detalhes', min: 68 },
  { id: 'author', label: 'Atendente', min: 142 },
  { id: 'day', label: 'Data e horário', min: 136 },
  { id: 'duration', label: 'Duração', min: 96 },
  { id: 'attendance', label: 'Atendimento', min: 126 },
  { id: 'travel', label: 'Deslocamento', min: 118 },
  { id: 'billing', label: 'Cobrança', min: 124 },
  { id: 'value', label: 'Valor', min: 120 },
  { id: 'actions', label: 'Ações', min: 68 },
];

export function useWorklogWidths(canViewValues: boolean) {
  const { config, isLoading, setColumnSizing } =
    useUserScreenConfig('ticket-worklogs');
  const [preview, setPreview] = useState<Record<string, number>>();
  const visible = columns.filter((col) => canViewValues || col.id !== 'value');
  const sizing = preview ?? config.grid.columnSizing ?? {};
  const manual = visible.some(({ id }) => sizing[id] != null);
  function commit(next: Record<string, number>) {
    setPreview(undefined);
    setColumnSizing(
      Object.fromEntries(
        visible.map(({ id }) => [id, Math.max(48, Math.min(2048, next[id]))]),
      ),
    );
  }
  return {
    visible,
    sizing,
    manual,
    isLoading,
    setPreview,
    commit,
    restore: () => setColumnSizing({}),
  };
}

export function WorklogColumns({
  order,
  widths,
}: {
  order: WorklogOrderControls;
  widths: ReturnType<typeof useWorklogWidths>;
}) {
  const [more, setMore] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstOption = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (more) firstOption.current?.focus();
  }, [more]);
  const MoreIcon = more ? ChevronUp : ChevronDown;
  const ids = widths.visible.map((c) => c.id);
  // Dividir a sobra só entre colunas de dados preserva os dois controles de 68 px.
  const minimum = widths.visible.reduce((sum, col) => sum + col.min, 0);
  const extra = `(100cqi - ${minimum}px) / ${ids.length - 2}`;
  return (
    <thead
      data-more={more || undefined}
      onKeyDown={(event) => {
        if (
          more &&
          event.key === 'Escape' &&
          trigger.current?.getClientRects().length
        ) {
          event.preventDefault();
          event.stopPropagation();
          setMore(false);
          trigger.current.focus();
        }
      }}
    >
      <tr className="bg-gray-80/80 border-b border-gray-200 text-gray-600 text-[12px] font-medium">
        {widths.visible.map(({ id, label, min }) => {
          const field =
            id === 'details' || id === 'actions' || id === 'travel' ? null : id;
          const active = field === order.sortField;
          const fixed = id === 'details' || id === 'actions';
          const Arrow = order.sortDir === 'asc' ? ChevronUp : ChevronDown;
          const width = fixed
            ? min + 'px'
            : widths.manual
              ? Math.max(min, widths.sizing[id] ?? min) + 'px'
              : `calc(${min}px + ${extra})`;
          return (
            <th
              key={id}
              scope="col"
              aria-label={label}
              data-column={id}
              data-sortable={field ? true : undefined}
              aria-sort={
                active
                  ? order.sortDir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined
              }
              style={
                {
                  '--worklog-width': width,
                } as CSSProperties
              }
              className="relative py-2 px-3 font-medium"
            >
              {field ? (
                <button
                  type="button"
                  ref={id === 'author' ? firstOption : undefined}
                  data-testid={`worklog-sort-${id}-btn`}
                  onClick={() => order.onSort(field)}
                  className="ez-touch-target ez-focus inline-flex items-center gap-1 text-left font-medium hover:text-brand-700 cursor-pointer"
                >
                  {id === 'day' ? (
                    <span>
                      Data<span className="worklog-wide"> e horário</span>
                    </span>
                  ) : (
                    label
                  )}
                  {active && (
                    <Arrow
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-brand-700"
                    />
                  )}
                </button>
              ) : id === 'details' ? (
                <span className="sr-only">{label}</span>
              ) : (
                <span className="worklog-wide">{label}</span>
              )}
              {id === 'actions' && (
                <button
                  type="button"
                  className="worklog-more ez-touch-target ez-focus items-center gap-1 rounded-control cursor-pointer"
                  ref={trigger}
                  aria-label="Mais opções de ordenação"
                  aria-expanded={more}
                  onClick={() => setMore(!more)}
                >
                  Mais <MoreIcon aria-hidden="true" className="size-4" />
                </button>
              )}
              {!fixed && !widths.isLoading && (
                <div className="worklog-resizer">
                  <EzColumnResizeHandle
                    id={id}
                    columnIds={ids}
                    sizing={widths.sizing}
                    minSize={min}
                    maxSize={2048}
                    onResize={widths.setPreview}
                    onCommit={widths.commit}
                  />
                </div>
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
