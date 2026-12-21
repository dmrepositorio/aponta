// Tabela do histórico de apontamentos: cabeçalho com a ordenação, linhas e totais (issue 674).
import type { Dispatch, SetStateAction } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Worklog } from '../../hooks/useWorklogs';
import { EzGridWrapper } from '../ds';
import {
  formatWorklogMinutes,
  formatWorklogValue,
} from './ticketWorklogsFormat';
import { TicketWorklogsRow, type WorklogRowActions } from './TicketWorklogsRow';

export function TicketWorklogsTable({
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
  sortDir: 'asc' | 'desc';
  setSortDir: Dispatch<SetStateAction<'asc' | 'desc'>>;
  visibleWorklogs: Worklog[];
  visibleTotalMinutes: number;
  visibleTotalValue: number | null;
}) {
  return (
    // O raio vai como valor, e não como rounded-control: o tailwind-merge não
    // conhece essa classe e deixaria os 12px do wrapper junto (issue 704).
    <EzGridWrapper
      tableLabel="Apontamentos do chamado"
      className="rounded-[var(--radius-control)]"
      tableClassName="text-[13px]"
    >
      <thead>
        <tr className="bg-gray-80/80 border-b border-gray-200 text-gray-500 text-[12px] font-medium">
          <th className="py-2.5 px-3 w-8"></th>
          <th className="py-2.5 px-3">Atendente</th>
          <th className="py-2.5 px-3">
            <button
              type="button"
              data-testid="worklog-sort-day-btn"
              onClick={() =>
                setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
              }
              className="inline-flex items-center gap-1 hover:text-gray-800 cursor-pointer"
            >
              Data do apontamento
              {sortDir === 'asc' ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </th>
          <th className="py-2.5 px-3">Atendimento</th>
          <th className="py-2.5 px-3">Deslocamento</th>
          <th className="py-2.5 px-3">Contrato / Serviço avulso</th>
          {canViewValues && <th className="py-2.5 px-3">Valor</th>}
          <th className="py-2.5 px-3 text-right">Ações</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100 bg-surface">
        {visibleWorklogs.length === 0 && (
          <tr>
            <td
              colSpan={canViewValues ? 8 : 7}
              className="py-8 px-3 text-center text-[13px] text-gray-500"
              data-testid="worklog-filter-empty"
            >
              Nenhum apontamento corresponde aos filtros selecionados.
            </td>
          </tr>
        )}
        {visibleWorklogs.map((wl: Worklog) => (
          <TicketWorklogsRow
            key={wl.id}
            wl={wl}
            isAdmin={isAdmin}
            user={user}
            expandedRows={expandedRows}
            toggleRow={toggleRow}
            canViewValues={canViewValues}
            canSeeValuation={canSeeValuation}
            handleDelete={handleDelete}
            deleteMutation={deleteMutation}
          />
        ))}
      </tbody>
      <tfoot>
        <tr className="bg-gray-80 border-t border-gray-200 text-[12px]">
          <td
            colSpan={canViewValues ? 6 : 7}
            className="py-2.5 px-3 font-medium text-gray-600"
          >
            Total de horas:{' '}
            <strong
              className="text-gray-900 font-mono"
              data-testid="worklog-footer-hours"
            >
              {formatWorklogMinutes(visibleTotalMinutes)}
            </strong>
          </td>
          {canViewValues && (
            <td className="py-2.5 px-3 font-medium text-gray-600" colSpan={2}>
              Total do valor:{' '}
              <strong
                className="text-gray-900 font-mono"
                data-testid="worklog-footer-value"
              >
                {visibleTotalValue == null
                  ? 'Valor desconhecido'
                  : formatWorklogValue(visibleTotalValue)}
              </strong>
            </td>
          )}
        </tr>
      </tfoot>
    </EzGridWrapper>
  );
}
