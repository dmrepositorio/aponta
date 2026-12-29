// Tabela de pré-apontamentos do cronômetro, com a paginação (issue 674).
import './ticketWorklogs.css';
import type { PreAppointment } from '../../hooks/usePreAppointments';
import { EzGridWrapper, EzPagination } from '../ds';
import { PRE_APPOINTMENTS_PAGE_SIZE } from './ticketWorklogsFormat';
import {
  TicketWorklogsPreAppointmentRow,
  type PreAppointmentRowActions,
} from './TicketWorklogsPreAppointmentRow';

export function TicketWorklogsPreAppointments({
  preAppointments,
  pagedPreAppointments,
  prePage,
  preTotalPages,
  setPrePage,
  running,
  timerInHeader,
  timerPaused,
  handleResumeTimer,
  handlePauseTimer,
  handleOpenFromPre,
  handleCancelTimer,
  user,
}: PreAppointmentRowActions & {
  preAppointments: PreAppointment[];
  pagedPreAppointments: PreAppointment[];
  prePage: number;
  preTotalPages: number;
  setPrePage: (page: number) => void;
}) {
  return (
    <div className="space-y-1.5" data-testid="worklog-pre-appointments">
      <span className="text-[12px] font-medium text-gray-700">
        Pré-apontamentos
      </span>
      <EzGridWrapper
        tableLabel="Pré-apontamentos"
        className="worklog-frame rounded-[6px]"
        tableClassName="worklog-pre sm:min-w-0 text-[12px]"
      >
        <thead>
          <tr className="bg-gray-80/80 border-b border-gray-200 text-gray-500 text-[11px] font-medium">
            <th className="py-1.5 px-2">Atendente</th>
            <th className="py-1.5 px-2">Data do pré-apontamento</th>
            <th className="py-1.5 px-2">Início</th>
            <th className="py-1.5 px-2">Fim</th>
            <th className="py-1.5 px-2 text-right">Ações</th>
          </tr>
        </thead>
        <tbody className="bg-surface">
          {pagedPreAppointments.map((item) => (
            <TicketWorklogsPreAppointmentRow
              key={item.id}
              item={item}
              running={running}
              timerInHeader={timerInHeader}
              timerPaused={timerPaused}
              handleResumeTimer={handleResumeTimer}
              handlePauseTimer={handlePauseTimer}
              handleOpenFromPre={handleOpenFromPre}
              handleCancelTimer={handleCancelTimer}
              user={user}
            />
          ))}
        </tbody>
      </EzGridWrapper>
      {preAppointments.length > PRE_APPOINTMENTS_PAGE_SIZE && (
        <div className="flex justify-end" data-testid="worklog-pre-pagination">
          <EzPagination
            currentPage={prePage}
            totalPages={preTotalPages}
            totalItems={preAppointments.length}
            pageSize={PRE_APPOINTMENTS_PAGE_SIZE}
            onChange={setPrePage}
          />
        </div>
      )}
    </div>
  );
}
