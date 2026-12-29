// Título do histórico, filtros (atendente e atendimento) e expandir ou recolher todos (issue 674).
import {
  useId,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { ChevronDown, ChevronUp, Funnel } from 'lucide-react';
import type { AttendanceType, Worklog } from '../../hooks/useWorklogs';
import { EzButton, EzSelect } from '../ds';
import { cn } from '../ds/utils';
import { WorklogDayField } from './WorklogDayField';
import type { HistoryPeriod } from './ticketWorklogsSummary';

interface HistoryDaysProps {
  period: HistoryPeriod;
  setPeriod: (next: HistoryPeriod) => void;
}

function HistoryDays({ period, setPeriod }: HistoryDaysProps) {
  const [reset, setReset] = useState(0);
  return (
    <div
      role="group"
      aria-label="Dias do histórico"
      className="flex min-w-0 basis-full flex-wrap items-end gap-2"
    >
      <div
        key={reset}
        className="grid w-full max-w-[20rem] min-w-0 grid-cols-2 gap-2"
      >
        <WorklogDayField
          filter="Início"
          value={period.start}
          onChange={(start) => setPeriod({ ...period, start })}
        />
        <WorklogDayField
          filter="Fim"
          value={period.end}
          onChange={(end) => setPeriod({ ...period, end })}
        />
      </div>
      {(period.start || period.end) && (
        <EzButton
          type="button"
          size="small"
          variant="tertiary"
          label="Limpar período"
          onClick={() => {
            setPeriod({ start: '', end: '' });
            setReset(reset + 1);
          }}
        />
      )}
      {period.end && period.start > period.end && (
        <p role="alert" className="basis-full text-xs text-red-700">
          Escolha uma data de Fim igual ou posterior ao Início.
        </p>
      )}
    </div>
  );
}

export function TicketWorklogsHistoryToolbar({
  worklogs,
  filterAuthorId,
  setFilterAuthorId,
  filterAttendance,
  setFilterAttendance,
  period,
  setPeriod,
  authorOptions,
  toggleExpandAll,
  allRowsExpanded,
}: HistoryDaysProps & {
  worklogs: Worklog[];
  filterAuthorId: string;
  setFilterAuthorId: Dispatch<SetStateAction<string>>;
  filterAttendance: '' | AttendanceType;
  setFilterAttendance: Dispatch<SetStateAction<'' | AttendanceType>>;

  authorOptions: (readonly [string, string])[];
  toggleExpandAll: () => void;
  allRowsExpanded: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const count =
    Number(Boolean(filterAuthorId)) + Number(Boolean(filterAttendance));
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 pt-1"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <span className="text-sm font-semibold text-gray-900">Histórico</span>
      {worklogs.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="worklog-expand-all-btn"
              onClick={toggleExpandAll}
              className="ez-touch-target ez-focus inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium text-gray-600 hover:text-gray-900 bg-gray-80 hover:bg-gray-100 rounded-control border border-gray-200 cursor-pointer"
            >
              {allRowsExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" /> Recolher todos
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" /> Expandir todos
                </>
              )}
            </button>
            <button
              type="button"
              ref={trigger}
              data-testid="worklog-filter-funnel-btn"
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              onClick={() => setOpen(!open)}
              className={cn(
                'ez-touch-target ez-focus inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-control border cursor-pointer',
                count || open
                  ? 'text-brand-700 bg-brand-50 border-brand-200'
                  : 'text-gray-600 hover:text-gray-900 bg-gray-80 hover:bg-gray-100 border-gray-200',
              )}
            >
              <Funnel aria-hidden="true" className="size-3.5" /> Filtros
              {count > 0 && ` (${count})`}
            </button>
          </div>
          <HistoryDays period={period} setPeriod={setPeriod} />
          {open && (
            <div
              role="group"
              aria-label="Filtros do histórico"
              id={panelId}
              data-testid="worklog-filter-popover"
              className="flex basis-full min-w-0 flex-wrap items-end gap-2 rounded-control bg-gray-80 p-2"
            >
              <EzSelect
                variant="compact"
                className="min-w-0 sm:max-w-56"
                id="worklog-filter-author"
                data-testid="worklog-filter-author"
                label="Atendente"
                value={filterAuthorId}
                onChange={(e) => setFilterAuthorId(e.target.value)}
              >
                <option value="">Todos</option>
                {authorOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </EzSelect>
              <EzSelect
                variant="compact"
                className="min-w-0 sm:max-w-56"
                id="worklog-filter-attendance"
                data-testid="worklog-filter-attendance"
                label="Atendimento"
                value={filterAttendance}
                onChange={(e) =>
                  setFilterAttendance(e.target.value as '' | AttendanceType)
                }
              >
                <option value="">Todos</option>
                <option value="REMOTE">Remoto</option>
                <option value="ON_SITE">Presencial</option>
              </EzSelect>
              <EzButton
                type="button"
                variant="tertiary"
                className="ez-touch-target justify-self-start text-brand-700"
                size="small"
                label="Limpar filtros"
                onClick={() => {
                  setFilterAuthorId('');
                  setFilterAttendance('');
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
