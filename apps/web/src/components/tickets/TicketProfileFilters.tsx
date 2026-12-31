import { useState, type ReactNode } from 'react';
import { EzTooltip } from '../ds';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { ListFilter } from 'lucide-react';
import { useTickets, type TicketFiltersInput } from '../../hooks/useTickets';
import type { Role } from '../../stores/authStore';
import { CLEAR_STATUS_FILTERS } from './TicketShortcuts';

type Option = readonly [string, TicketFiltersInput];
const waiting: Option = ['Sem responsável', { unassigned: true }];
const late: Option = ['Vencidos', { overdue: true }];
const underway: Option = ['Em andamento', { status: 'IN_PROGRESS' }];
const finished: Option = ['Finalizados', { closedOnly: true }];
const shortcuts: Partial<Record<Role, Option[]>> = {
  AGENT: [
    ['Meus chamados', { mine: true }],
    late,
    waiting,
    ['Pausados', { paused: true }],
  ],
  AGENT_MASTER: [
    waiting,
    late,
    ['Aguardando aprovação', { status: 'PENDING_APPROVAL' }],
    underway,
  ],
  CLIENT: [
    ['Aguardam você', { status: 'PENDING_CUSTOMER' }],
    underway,
    finished,
  ],
  CLIENT_MASTER: [
    ['Em aberto', { notClosed: true }],
    ['Aguardando resposta', { status: 'PENDING_CUSTOMER' }],
    finished,
  ],
};
type Props = {
  filters: TicketFiltersInput;
  select: (filters: TicketFiltersInput) => void;
};
function ProfileFilter({
  option: [label, criteria],
  filters,
  select,
  explainLate,
}: Props & { option: Option; explainLate: boolean }) {
  const [showHint, setShowHint] = useState(false);
  const explanation = explainLate
    ? 'Chamados abertos com prazo de resposta ou de resolução vencido.'
    : undefined;
  const active = Object.entries(criteria).every(
    ([key, value]) => filters[key as keyof TicketFiltersInput] === value,
  );
  const scope = { ...filters, ...CLEAR_STATUS_FILTERS, page: 1 };
  const target = { ...scope, ...criteria };
  const result = useTickets({ ...target, limit: 1 });
  const total =
    result.isError || result.isPlaceholderData
      ? undefined
      : result.data?.meta?.total;
  const button = (
    <button
      type="button"
      aria-pressed={active}
      aria-description={explanation}
      onClick={() => select(active ? scope : target)}
      className="inline-flex min-h-11 items-center justify-between gap-1.5 border-b-2 border-transparent text-left text-xs font-medium text-gray-700 hover:text-brand-700 focus-visible:outline-brand-600 aria-pressed:border-brand-600 aria-pressed:text-brand-700 sm:text-[13px]"
    >
      {label}
      <span
        className={`rounded px-1.5 py-0.5 text-xs tabular-nums ${criteria.overdue && total ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'}`}
      >
        {total ?? '–'}
      </span>
    </button>
  );
  return explanation ? (
    <EzTooltip
      onFocus={() => setShowHint(true)}
      onBlur={() => setShowHint(false)}
      onMouseEnter={() => setShowHint(true)}
      onMouseLeave={() => setShowHint(false)}
      onKeyDown={(event) => {
        if (showHint && event.key === 'Escape') {
          event.preventDefault();
          setShowHint(false);
        }
      }}
      open={showHint}
      content={
        <span className="min-w-56 whitespace-normal text-center">
          {explanation}
        </span>
      }
    >
      {button}
    </EzTooltip>
  ) : (
    button
  );
}

export function TicketProfileFilters({
  role,
  filters,
  select,
  list,
  children,
}: Props & { role?: Role; list: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const mobile = useMediaQuery('(max-width: 720px)');
  const options = role && shortcuts[role];
  if (!options) return children;
  return (
    <div>
      <div
        role="group"
        aria-label="Filtros rápidos"
        className="grid grid-cols-2 gap-x-3 border-b border-gray-200 sm:flex sm:flex-wrap sm:gap-x-5"
      >
        {options.map((option) => (
          <ProfileFilter
            key={option[0]}
            option={option}
            explainLate={!list && !mobile && !!option[1].overdue}
            filters={filters}
            select={select}
          />
        ))}
        {list && (
          <button
            type="button"
            aria-label="Mais atalhos"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="inline-flex min-h-11 items-center gap-1 text-[13px] text-gray-700 hover:text-brand-700 sm:ml-auto"
          >
            <ListFilter size={16} />
            Mais
          </button>
        )}
      </div>
      {expanded && children}
    </div>
  );
}
