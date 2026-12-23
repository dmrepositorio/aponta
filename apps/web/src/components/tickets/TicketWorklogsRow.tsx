// Linha do histórico de apontamentos, com o detalhamento expandido (issue 674). O
// `WorklogDescriptionView` continua exportado pelo `TicketWorklogs.tsx`.
import { Fragment } from 'react';
import { ChevronDown, ChevronUp, Trash2, User } from 'lucide-react';
import type { useDeleteWorklog, Worklog } from '../../hooks/useWorklogs';
import { brasiliaDatePtBr } from '../../lib/brasiliaTime';
import { WorklogValuation } from '../contracts/WorklogValuation';
import { EzTag } from '../ds';
import { RichContentView } from './RichContentView';
import {
  formatAttendanceType,
  formatDurationBadge,
  formatTimeOfDay,
  formatWorklogValue,
  valuationTypeLabels,
  type WorklogAuthUser,
} from './ticketWorklogsFormat';

export function WorklogDescriptionView({
  description,
}: {
  description: string;
}) {
  return <RichContentView content={description} />;
}

export type WorklogRowActions = {
  isAdmin: boolean;
  user: WorklogAuthUser;
  expandedRows: Record<string, boolean>;
  toggleRow: (id: string) => void;
  canViewValues: boolean;
  canSeeValuation: boolean;
  handleDelete: (worklogId: string) => Promise<void>;
  deleteMutation: ReturnType<typeof useDeleteWorklog>;
};

export function TicketWorklogsRow({
  wl,
  isAdmin,
  user,
  expandedRows,
  toggleRow,
  canViewValues,
  canSeeValuation,
  handleDelete,
  deleteMutation,
}: WorklogRowActions & { wl: Worklog }) {
  const canDelete = isAdmin || wl.authorId === user?.sub;
  const isRowExpanded = Boolean(expandedRows[wl.id]);
  const formattedDate =
    wl.timeConvention === 'UTC'
      ? brasiliaDatePtBr(new Date(wl.startTime))
      : wl.startTime.slice(0, 10).split('-').reverse().join('/');
  const formattedRange = `${formatTimeOfDay(wl.startTime, wl.timeConvention)} - ${formatTimeOfDay(wl.endTime, wl.timeConvention)}`;

  const reference = `${wl.author?.name || 'Técnico'}, ${formattedDate}, ${formattedRange}`;
  const detailsLabel = isRowExpanded
    ? 'Recolher detalhes'
    : 'Expandir detalhes';
  return (
    <Fragment>
      <tr
        data-testid={`worklog-item-${wl.id}`}
        className="worklog-entry hover:bg-gray-80/60 transition-colors group"
      >
        <td className="py-3 px-3 text-center">
          <button
            type="button"
            onClick={() => toggleRow(wl.id)}
            className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-gray-600 hover:text-gray-700 rounded cursor-pointer"
            title={detailsLabel}
            aria-expanded={isRowExpanded}
            aria-label={`${detailsLabel} · ${reference}`}
          >
            {isRowExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </td>

        <td className="py-3 px-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
              <User className="w-3.5 h-3.5" />
            </div>
            <span className="font-medium text-gray-900">
              {wl.author?.name || 'Técnico'}
            </span>
          </div>
        </td>

        <td className="py-3 px-3 whitespace-nowrap">
          <div className="flex items-center gap-2">
            <span className="text-gray-700">
              {formattedDate} {formattedRange}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-mono font-bold text-white bg-brand-600">
              {formatDurationBadge(wl.minutes)}
            </span>
          </div>
        </td>

        <td className="py-3 px-3 text-gray-600">
          <span aria-hidden="true" className="worklog-caption">
            Atendimento
          </span>
          {formatAttendanceType(wl.attendanceType)}
        </td>

        <td className="py-3 px-3 text-gray-600">
          <span aria-hidden="true" className="worklog-caption">
            Deslocamento
          </span>
          Nenhum
        </td>

        <td className="py-3 px-3">
          <EzTag
            label={wl.billable ? 'Faturável' : 'Não Faturável'}
            variant={wl.billable ? 'green' : 'gray'}
          />
          {wl.approvalStatus === 'PENDING' && (
            <EzTag
              label="Pendente de liberação"
              variant="yellow"
              className="mt-1"
              data-testid="worklog-pending-mark"
              title={wl.approvalReason ?? undefined}
            />
          )}
          {canSeeValuation && (
            <span className="block text-xs text-gray-500">
              {valuationTypeLabels[wl.valuationType]}
              {wl.valuationType === 'CONTRACT'
                ? ` · ${wl.valuationSnapshot?.contractName || wl.contractId || 'Legado / sem contrato vinculado'}`
                : ''}
            </span>
          )}
        </td>

        {canViewValues && (
          <td className="py-3 px-3 font-mono text-gray-700">
            <div className="flex items-center gap-1.5">
              <span>
                {wl.valueCents == null && wl.value == null
                  ? 'Valor desconhecido'
                  : formatWorklogValue(
                      wl.valueCents != null ? wl.valueCents / 100 : wl.value,
                    )}
              </span>
              <span className="text-[10px] text-gray-400">
                ({valuationTypeLabels[wl.valuationType]})
              </span>
            </div>
          </td>
        )}

        <td className="py-3 px-3 text-right">
          {canDelete && (
            <button
              type="button"
              data-testid={`worklog-delete-button-${wl.id}`}
              onClick={() => handleDelete(wl.id)}
              disabled={deleteMutation.isPending}
              className="ez-touch-target ez-focus inline-grid size-8 place-items-center text-gray-600 hover:text-red-600 rounded hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
              title="Excluir apontamento"
              aria-label={`Excluir apontamento · ${reference}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </td>
      </tr>
      {isRowExpanded && (
        <tr data-testid={`worklog-detail-${wl.id}`} className="bg-gray-80/70">
          <td colSpan={canViewValues ? 8 : 7} className="px-4 py-3">
            <div className="text-[12px] bg-white p-3 rounded-[6px] border border-gray-200 text-gray-800">
              <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block mb-2">
                Detalhamento das atividades
              </span>
              <WorklogDescriptionView description={wl.description} />
              {canSeeValuation && (
                <WorklogValuation worklog={wl} showFinancial={canViewValues} />
              )}
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
