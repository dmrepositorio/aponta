// Tabela do histórico de apontamentos: cabeçalho com a ordenação, linhas e totais (issue 674).
import './ticketWorklogs.css';
import { WorklogColumns, useWorklogWidths } from './WorklogColumns';
import type { WorklogOrderControls } from './ticketWorklogOrder';
import type { Worklog } from '../../hooks/useWorklogs';
import { EzGridWrapper } from '../ds';
import {
  formatWorklogMinutes,
  formatWorklogValue,
} from './ticketWorklogsFormat';
import { TicketWorklogsRow, type WorklogRowActions } from './TicketWorklogsRow';

export function TicketWorklogsTable({
  order,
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
  order: WorklogOrderControls;
  visibleWorklogs: Worklog[];
  visibleTotalMinutes: number;
  visibleTotalValue: number | null;
}) {
  const widths = useWorklogWidths(canViewValues);
  return (
    <>
      {/* O raio vai como valor, e não como rounded-control: o tailwind-merge não
    conhece essa classe e deixaria os 12px do wrapper junto (issue 704). */}
      <EzGridWrapper
        tableLabel="Apontamentos do chamado"
        data-manual={widths.manual || undefined}
        className="worklog-frame rounded-[var(--radius-control)]"
        tableClassName="worklog-history sm:min-w-0 text-[13px]"
      >
        <WorklogColumns order={order} widths={widths} />
        <tbody className="bg-surface">
          {visibleWorklogs.length === 0 && (
            <tr>
              <td
                colSpan={canViewValues ? 9 : 8}
                className="py-8 px-3 text-center text-[13px] text-gray-500"
                data-testid="worklog-filter-empty"
              >
                Nenhum apontamento corresponde aos filtros selecionados.
              </td>
            </tr>
          )}
          {visibleWorklogs.map((wl: Worklog, index) => (
            <TicketWorklogsRow
              key={wl.id}
              striped={index % 2 === 1}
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
              colSpan={canViewValues ? 7 : 8}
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
      {widths.manual && (
        <button
          type="button"
          onClick={widths.restore}
          className="ez-focus ez-touch-target rounded-control text-[13px] font-medium text-brand-700 hover:underline"
        >
          Restaurar larguras
        </button>
      )}
    </>
  );
}
