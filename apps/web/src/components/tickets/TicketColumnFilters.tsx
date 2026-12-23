import { createContext, useContext, useState, type ReactNode } from 'react';
import { Filter, X } from 'lucide-react';
import { EzTag } from '../ds';
import { EzColumnFilterPopover } from '../ds/EzColumnFilterPopover';
import {
  isTicketFilterColumn,
  serializeTicketColumnFilters,
  type TicketColumnFilters,
  type TicketFilterColumn,
} from '../../lib/ticketColumnFilters';
import { COLUMNS, sourceLabels } from './ticketListColumns';
import { priorityLabels, statusLabels } from './TicketCard';

type Choice = { value: string; count: number };
type Target = { column: TicketFilterColumn; trigger: HTMLButtonElement };
type Panel = Target & { options?: Choice[]; error?: string };
const FilterContext = createContext<{
  filters: TicketColumnFilters;
  open: (target: Target) => void;
  active?: TicketFilterColumn;
} | null>(null);

const labelMaps: Partial<Record<TicketFilterColumn, Record<string, string>>> = {
  origin: sourceLabels,
  priority: priorityLabels,
  status: statusLabels,
};
function labelOf(column: TicketFilterColumn, value: string) {
  if (!value) return column === 'agent' ? 'Não atribuído' : '(Em branco)';
  const labels = labelMaps[column];
  return labels && Object.hasOwn(labels, value) ? labels[value] : value;
}

function updateFilters(
  filters: TicketColumnFilters,
  key: TicketFilterColumn,
  values?: string[],
) {
  const result = { ...filters };
  if (values?.length) result[key] = values;
  else delete result[key];
  return result;
}

export function TicketColumnFilterButton({
  id,
  label,
  mobile = false,
}: {
  id: string;
  label: string;
  mobile?: boolean;
}) {
  const ctx = useContext(FilterContext);
  if (!ctx || !isTicketFilterColumn(id)) return null;
  const filtered = Boolean(ctx.filters[id]);
  return (
    <button
      type="button"
      aria-label={'Filtrar ' + label}
      title={'Filtrar ' + label}
      aria-haspopup="dialog"
      aria-expanded={ctx.active === id}
      aria-pressed={filtered}
      onClick={(event) =>
        ctx.open({ column: id, trigger: event.currentTarget })
      }
      className="ez-focus ez-touch-target inline-flex shrink-0 items-center justify-center gap-1 rounded-control p-1.5 align-middle text-gray-500 hover:bg-gray-100 hover:text-gray-900 aria-pressed:bg-brand-100 aria-pressed:text-brand-700"
    >
      <Filter
        size={14}
        aria-hidden="true"
        fill={filtered ? 'currentColor' : 'none'}
      />
      {mobile && label}
    </button>
  );
}

export function TicketColumnFilterProvider({
  filters = {},
  load,
  onChange,
  children,
}: {
  filters?: TicketColumnFilters;
  load: (column: TicketFilterColumn) => Promise<Choice[]>;
  onChange: (filters?: TicketColumnFilters) => void;
  children: ReactNode;
}) {
  const [panel, setPanel] = useState<Panel>();
  function open(target: Target) {
    setPanel(target);
    // Ignorar respostas tardias se o painel já foi fechado ou trocado.
    load(target.column).then(
      (options) =>
        setPanel((current) =>
          current === target ? { ...target, options } : current,
        ),
      () =>
        setPanel((current) =>
          current === target
            ? {
                ...target,
                error: 'Falha ao buscar valores. Feche e tente novamente.',
              }
            : current,
        ),
    );
  }
  function apply(column: TicketFilterColumn, values?: string[]) {
    const next = updateFilters(filters, column, values);
    onChange(Object.keys(next).length ? next : undefined);
  }
  const column = panel?.column;
  const selected = column ? (filters[column] ?? []) : [];
  const options = panel?.options ?? [];
  const available = new Set(options.map((item) => item.value));
  // Outra coluna pode excluir temporariamente um valor já selecionado.
  const missing = selected
    .filter((value) => !available.has(value))
    .map((value) => ({ value, count: 0 }));
  return (
    <FilterContext.Provider value={{ filters, open, active: column }}>
      {children}
      {panel && column && (
        <EzColumnFilterPopover
          key={column}
          triggerElement={panel.trigger}
          columnTitle={COLUMNS.find((c) => c.id === column)!.label}
          loading={!panel.options && !panel.error}
          loadError={panel.error}
          uniqueValues={[...missing, ...options].map((item) => ({
            ...item,
            label: labelOf(column, item.value),
          }))}
          currentFilter={selected}
          onClose={() => setPanel(undefined)}
          validateSelection={(values) => {
            if (!values.length)
              return 'Marque um ou mais valores para aplicar.';
            if (
              !serializeTicketColumnFilters(
                updateFilters(filters, column, values),
              )
            )
              return 'Seleção muito grande. Reduza a quantidade de valores.';
            return undefined;
          }}
          onApply={(values) => apply(column, values)}
        />
      )}
    </FilterContext.Provider>
  );
}

export function TicketColumnFilterSummary({
  filters,
  onChange,
}: {
  filters?: TicketColumnFilters;
  onChange: (filters?: TicketColumnFilters) => void;
}) {
  if (!filters) return null;
  return (
    <div
      className="flex flex-wrap gap-2"
      role="group"
      aria-label="Filtros de coluna"
    >
      {COLUMNS.map(({ id, label }) => {
        if (!isTicketFilterColumn(id)) return null;
        const values = filters[id];
        if (!values?.length) return null;
        const text =
          label + ': ' + values.map((value) => labelOf(id, value)).join(', ');
        return (
          <EzTag
            key={id}
            variant="gray"
            label={text}
            title={text}
            className="max-w-full [&_span]:truncate"
            aria-label={'Remover filtro ' + text}
            rightIcon={<X aria-hidden="true" className="h-3 w-3" />}
            onClick={() => {
              const remaining = updateFilters(filters, id);
              onChange(Object.keys(remaining).length ? remaining : undefined);
            }}
          />
        );
      })}
    </div>
  );
}

export function TicketMobileColumnFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) return null;
  return (
    <details className="w-full text-sm">
      <summary className="ez-focus cursor-pointer py-3">
        Filtrar por coluna
      </summary>
      <div className="flex flex-wrap gap-2">
        {COLUMNS.map(({ id, label }) => (
          <TicketColumnFilterButton key={id} id={id} label={label} mobile />
        ))}
      </div>
    </details>
  );
}
