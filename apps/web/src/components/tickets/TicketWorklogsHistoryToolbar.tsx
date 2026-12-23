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
import { EzButton, EzComboBox } from '../ds';
import { cn } from '../ds/utils';

export function TicketWorklogsHistoryToolbar({
  worklogs,
  filterAuthorId,
  setFilterAuthorId,
  filterAttendance,
  setFilterAttendance,
  authorOptions,
  toggleExpandAll,
  allRowsExpanded,
}: {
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
      <span className="text-[13px] font-medium text-gray-700">
        Histórico de Apontamentos
      </span>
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
          {open && (
            <div
              role="group"
              aria-label="Filtros do histórico"
              id={panelId}
              data-testid="worklog-filter-popover"
              className="grid basis-full min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] items-end gap-3 rounded-control border border-gray-200 bg-gray-80 p-3"
            >
              <EzComboBox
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
              </EzComboBox>
              <EzComboBox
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
              </EzComboBox>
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
