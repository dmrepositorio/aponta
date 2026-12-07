// Área do histórico: aviso de liberação pendente, carregando, erro, vazio e a tabela (issue 674).
import type { Dispatch, SetStateAction } from 'react';
import type { Worklog } from '../../hooks/useWorklogs';
import { EzAlert, EzSpinner } from '../ds';
import type { WorklogRowActions } from './TicketWorklogsRow';
import { TicketWorklogsTable } from './TicketWorklogsTable';

export function TicketWorklogsHistory({
  approvalNotice,
  setApprovalNotice,
  isLoading,
  isError,
  worklogs,
  sortDir,
  setSortDir,
  visibleWorklogs,
  visibleTotalMinutes,
  visibleTotalValue,
  isAdmin,
  user,
  expandedRows,
  toggleRow,
  canViewValues,
  canSeeValuation,
  handleDelete,
  deleteMutation,
}: WorklogRowActions & {
  approvalNotice: string | null;
  setApprovalNotice: Dispatch<SetStateAction<string | null>>;
  isLoading: boolean;
  isError: boolean;
  worklogs: Worklog[];
  sortDir: 'asc' | 'desc';
  setSortDir: Dispatch<SetStateAction<'asc' | 'desc'>>;
  visibleWorklogs: Worklog[];
  visibleTotalMinutes: number;
  visibleTotalValue: number | null;
}) {
  return (
    <div className="space-y-2">
      {approvalNotice !== null && (
        <EzAlert
          variant="warning"
          data-testid="worklog-approval-notice"
          title="Apontamento enviado para liberação"
          onClose={() => setApprovalNotice(null)}
        >
          {approvalNotice}
        </EzAlert>
      )}
      {isLoading && (
        <div className="py-4 flex justify-center" role="status">
          <EzSpinner label="Carregando apontamentos…" />
        </div>
      )}

      {isError && (
        <EzAlert variant="error">
          Falha ao carregar apontamentos de horas deste chamado.
        </EzAlert>
      )}

      {!isLoading && !isError && worklogs.length === 0 && (
        <p className="text-[13px] text-gray-500 italic text-center py-6 bg-gray-80/50 rounded-[6px] border border-dashed border-gray-200">
          Nenhum apontamento de horas registrado neste chamado até o momento.
        </p>
      )}

      {!isLoading && !isError && worklogs.length > 0 && (
        <TicketWorklogsTable
          sortDir={sortDir}
          setSortDir={setSortDir}
          visibleWorklogs={visibleWorklogs}
          visibleTotalMinutes={visibleTotalMinutes}
          visibleTotalValue={visibleTotalValue}
          isAdmin={isAdmin}
          user={user}
          expandedRows={expandedRows}
          toggleRow={toggleRow}
          canViewValues={canViewValues}
          canSeeValuation={canSeeValuation}
          handleDelete={handleDelete}
          deleteMutation={deleteMutation}
        />
      )}
    </div>
  );
}
