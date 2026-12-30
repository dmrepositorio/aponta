// Linha do histórico de apontamentos, com o detalhamento expandido (issue 674). O
// `WorklogDescriptionView` continua exportado pelo `TicketWorklogs.tsx`.
import { Fragment } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { useDeleteWorklog, Worklog } from '../../hooks/useWorklogs';
import { WorklogValuation } from '../contracts/WorklogValuation';
import { EzTag } from '../ds';
import { RichContentView } from './RichContentView';
import { AttachmentLinks } from './AttachmentLinks';
import {
  formatAttendanceType,
  formatWorklogDate,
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
  striped,
  isAdmin,
  user,
  expandedRows,
  toggleRow,
  canViewValues,
  canSeeValuation,
  handleDelete,
  deleteMutation,
}: WorklogRowActions & { wl: Worklog; striped: boolean }) {
  const canDelete = isAdmin || wl.authorId === user?.sub;
  const isRowExpanded = Boolean(expandedRows[wl.id]);
  const formattedDate = formatWorklogDate(wl);
  const endDate = formatWorklogDate({ ...wl, startTime: wl.endTime });
  const start = formatTimeOfDay(wl.startTime, wl.timeConvention);
  const end = formatTimeOfDay(wl.endTime, wl.timeConvention);
  const finish = endDate === formattedDate ? end : `${endDate} ${end}`;
  const formattedRange = `${start} - ${finish}`;

  const reference = `${wl.author?.name || 'Técnico'}, ${formattedDate}, ${formattedRange}`;
  const detailsLabel = isRowExpanded
    ? 'Recolher detalhes'
    : 'Expandir detalhes';
  return (
    <Fragment>
      <tr
        data-testid={`worklog-item-${wl.id}`}
        data-stripe={striped}
        className="worklog-entry data-[stripe=true]:bg-gray-100/15 hover:bg-gray-100/60 transition-colors group"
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
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </button>
        </td>

        <td className="py-3 px-3">
          <span className="text-sm font-semibold text-gray-900">
            {wl.author?.name || 'Técnico'}
          </span>
        </td>

        <td className="worklog-date py-3 px-3 tabular-nums">
          {endDate === formattedDate ? (
            <>
              <span className="block font-medium text-gray-900">
                {formattedDate}
              </span>{' '}
              <span className="text-gray-600 whitespace-nowrap">
                <time dateTime={wl.startTime}>{start}</time> -{' '}
                <time dateTime={wl.endTime}>{end}</time>
              </span>
            </>
          ) : (
            <>
              <time className="block text-gray-900" dateTime={wl.startTime}>
                {formattedDate} {start}
              </time>{' '}
              <time className="block text-gray-600" dateTime={wl.endTime}>
                até {finish}
              </time>
            </>
          )}
        </td>
        <td className="worklog-duration py-3 px-3">
          <span className="text-sm tabular-nums font-semibold text-brand-800">
            {formatDurationBadge(wl.minutes)}
          </span>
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

        <WorklogBillingCells
          wl={wl}
          canViewValues={canViewValues}
          canSeeValuation={canSeeValuation}
        />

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
        <tr
          data-testid={`worklog-detail-${wl.id}`}
          data-stripe={striped}
          className="data-[stripe=true]:bg-gray-100/15"
        >
          <td colSpan={canViewValues ? 9 : 8} className="px-3 pb-3 pt-0">
            <div className="text-sm text-gray-800">
              <span className="text-xs font-medium text-gray-600 block mb-1">
                Detalhamento das atividades
              </span>
              <WorklogDescriptionView description={wl.description} />
              <AttachmentLinks attachments={wl.attachments} />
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

function WorklogBillingCells({
  wl,
  canViewValues,
  canSeeValuation,
}: Pick<WorklogRowActions, 'canViewValues' | 'canSeeValuation'> & {
  wl: Worklog;
}) {
  return (
    <>
      <td className="py-3 px-3">
        <div className="flex flex-wrap gap-2 items-center">
          <EzTag
            label={wl.billable ? 'Faturável' : 'Não Faturável'}
            variant={wl.billable ? 'green' : 'gray'}
          />
          {wl.approvalStatus === 'PENDING' && (
            <EzTag
              label="Pendente de liberação"
              variant="yellow"
              data-testid="worklog-pending-mark"
              title={wl.approvalReason ?? undefined}
            />
          )}
        </div>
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
            <span className="text-[11px] text-gray-600">
              ({valuationTypeLabels[wl.valuationType]})
            </span>
          </div>
        </td>
      )}
    </>
  );
}
