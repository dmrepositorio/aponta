// Título do histórico, filtros (atendente e atendimento) e expandir ou recolher todos (issue 674).
import type { Dispatch, SetStateAction } from 'react';
import { ChevronDown, ChevronUp, Funnel } from 'lucide-react';
import type { AttendanceType, Worklog } from '../../hooks/useWorklogs';
import { EzButton, EzComboBox, EzPopover } from '../ds';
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
  return (
    <div className="flex items-center justify-between pt-1 gap-2">
      <span className="text-[13px] font-medium text-gray-700">
        Histórico de Apontamentos
      </span>
      {worklogs.length > 0 && (
        <div className="flex items-center gap-2">
          <EzPopover
            align="right"
            trigger={
              <button
                type="button"
                data-testid="worklog-filter-funnel-btn"
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium rounded-[6px] border cursor-pointer',
                  filterAuthorId || filterAttendance
                    ? 'text-brand-700 bg-brand-50 border-brand-200'
                    : 'text-gray-600 hover:text-gray-900 bg-gray-80 hover:bg-gray-100 border-gray-200',
                )}
                title="Filtrar histórico"
              >
                <Funnel className="w-3.5 h-3.5" />
                Filtros
              </button>
            }
            content={
              <div
                className="w-64 space-y-3"
                data-testid="worklog-filter-popover"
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
                  size="x-small"
                  label="Limpar filtros"
                  onClick={() => {
                    setFilterAuthorId('');
                    setFilterAttendance('');
                  }}
                />
              </div>
            }
          />
          <button
            type="button"
            data-testid="worklog-expand-all-btn"
            onClick={toggleExpandAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium text-gray-600 hover:text-gray-900 bg-gray-80 hover:bg-gray-100 rounded-[6px] border border-gray-200 cursor-pointer"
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
        </div>
      )}
    </div>
  );
}
