import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { addMinutesToTime, prefillFromTimer } from '../../lib/brasiliaTime';
import { useAuthStore } from '../../stores/authStore';
import {
  useCanEditWorklogStartTime,
  useCanViewTicketValues,
  useEffectivePermissions,
} from '../../hooks/usePermissions';
import {
  useActivityTimer,
  type ActivityTimer,
} from '../../hooks/useActivityTimer';
import type { PreAppointment } from '../../hooks/usePreAppointments';
import {
  useWorklogs,
  useCreateWorklog,
  useDeleteWorklog,
  type AttendanceType,
} from '../../hooks/useWorklogs';
import type { Ticket } from '../../hooks/useTickets';
import { createWorklogSubmit } from './createWorklogSubmit';
import { PRE_APPOINTMENTS_PAGE_SIZE, toISO } from './ticketWorklogsFormat';
import type { WorklogOrder, WorklogSortField } from './ticketWorklogOrder';
import { summarizeWorklogs } from './ticketWorklogsSummary';
import { TicketWorklogFormModal } from './TicketWorklogFormModal';
import { TicketWorklogsHeader } from './TicketWorklogsHeader';
import { TicketWorklogsHistory } from './TicketWorklogsHistory';
import { TicketWorklogsHistoryToolbar } from './TicketWorklogsHistoryToolbar';
import { TicketWorklogsPreAppointments } from './TicketWorklogsPreAppointments';
import { TicketWorklogsSummaryCards } from './TicketWorklogsSummaryCards';
import { EzAlert } from '../ds';
import { uploadWorklogAttachments } from './uploadWorklogAttachments';
import { uploadWorklogImage } from './uploadWorklogImage';
import { useWorklogDraftAutosave } from './useWorklogDraftAutosave';
import { useWorklogFormFields } from './useWorklogFormFields';

// Issue 674: o componente guarda permissões, consultas, cronômetro, pré-apontamentos, estados da
// lista e o envio; campos, rascunho, formatos, contas e as partes da tela estão em arquivos
// ticketWorklogs*/TicketWorklog*/useWorklog* desta pasta. O que era exportado daqui continua.
export {
  PRE_APPOINTMENTS_PAGE_SIZE,
  formatAttendanceType,
  formatDurationBadge,
  formatTimerSeconds,
  formatWorklogMinutes,
  formatWorklogValue,
} from './ticketWorklogsFormat';
export { WorklogDescriptionView } from './TicketWorklogsRow';

export interface TicketWorklogsProps {
  ticketId: string;
  defaultModalOpen?: boolean;
  isModalOpen?: boolean;
  onModalOpenChange?: (open: boolean) => void;
  /** Shared with the ticket header play/stop (TiFlux). Falls back to a local timer. */
  timer?: ActivityTimer;
  /** Stages reachable from the ticket's current stage, for "Próximo Estágio" (paridade TiFlux). */
  nextStages?: Ticket['nextStages'];
}

export function TicketWorklogs({
  ticketId,
  defaultModalOpen = false,
  isModalOpen: controlledModalOpen,
  onModalOpenChange,
  timer: timerFromParent,
  nextStages = [],
}: TicketWorklogsProps) {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const canViewValues = useCanViewTicketValues();
  const canEditStart = useCanEditWorklogStartTime();
  const effectivePermissions = useEffectivePermissions();
  // DMTE-463: só admin ou grupo com LAUNCH_WORKLOG_GUARANTEE vê o tipo de valorização.
  const canSeeValuation =
    isAdmin ||
    !!effectivePermissions.data?.permissions.includes(
      'LAUNCH_WORKLOG_GUARANTEE',
    );
  /** The next stage that also closes the ticket, if the current stage can reach one. */
  const finalNextStage = nextStages.find((stage) => stage.isFinal);

  const [internalModalOpen, setInternalModalOpen] =
    useState<boolean>(defaultModalOpen);
  const isModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen;
  const setIsModalOpen = (open: boolean) => {
    setInternalModalOpen(open);
    onModalOpenChange?.(open);
  };

  const { data: worklogs = [], isLoading, isError } = useWorklogs(ticketId);
  const createMutation = useCreateWorklog(ticketId);
  const deleteMutation = useDeleteWorklog(ticketId);

  const localTimer = useActivityTimer(ticketId);
  const {
    items: preAppointments,
    running,
    timerPaused,
    timerActive,
    timerSeconds,
    handleStartTimer,
    handlePauseTimer,
    handleResumeTimer,
    handleStopTimer,
    handleCancelTimer,
  } = timerFromParent ?? localTimer;

  const [prePage, setPrePage] = useState(1);
  const preTotalPages = Math.max(
    1,
    Math.ceil(preAppointments.length / PRE_APPOINTMENTS_PAGE_SIZE),
  );
  const pagedPreAppointments = preAppointments.slice(
    (prePage - 1) * PRE_APPOINTMENTS_PAGE_SIZE,
    prePage * PRE_APPOINTMENTS_PAGE_SIZE,
  );

  useEffect(() => {
    if (prePage > preTotalPages) {
      setPrePage(preTotalPages);
    }
  }, [prePage, preTotalPages]);

  const applyPreToForm = (item?: PreAppointment) => {
    const source = item ?? running;
    if (!source) return;
    const start = new Date(source.beginning);
    const end = source.ending ? new Date(source.ending) : new Date();
    const prefill = prefillFromTimer(start, end, timerSeconds);
    setDay(prefill.day);
    setStartTimeOfDay(source.initTime || prefill.startTime);
    setEndTimeOfDay(source.endTime || prefill.endTime);
    setContractId(source.contractId || '');
    setPreAppointmentId(source.id);
  };

  const handleOpenFromPre = (item: PreAppointment) => {
    applyPreToForm(item);
    setIsModalOpen(true);
  };

  // Agent list for Admin author reassignment
  const queryClient = useQueryClient();
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const res =
        await api.get<{ id: string; name: string }[]>('/users/agents');
      return res.data;
    },
    enabled: isAdmin,
  });

  const fields = useWorklogFormFields({
    ticketId,
    isAdmin,
    canSeeValuation,
    canViewValues,
    effectivePermissions,
    canEditStart,
    isModalOpen,
  });
  const { day, setDay, startTimeOfDay } = fields;
  const { setStartTimeOfDay, endTimeOfDay, setEndTimeOfDay } = fields;
  const { contractId, setContractId, setPreAppointmentId } = fields;
  const { setIsUploadingImage, setUploadError } = fields;

  const [formError, setFormError] = useState<string | null>(null);
  // DMTE-462 T5: motivo explicado quando o lançamento salvo ficou pendente de liberação.
  const [approvalNotice, setApprovalNotice] = useState<string | null>(null);
  const [attachmentWarnings, setAttachmentWarnings] = useState<string[]>([]);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [order, setOrder] = useState<WorklogOrder>({
    sortField: 'day',
    sortDir: 'desc',
  });
  const visibleOrder: WorklogOrder =
    order.sortField === 'value' && !canViewValues
      ? { sortField: 'day', sortDir: 'desc' }
      : order;
  function sortHistory(field: WorklogSortField) {
    setOrder({
      sortField: field,
      sortDir:
        visibleOrder.sortField === field && visibleOrder.sortDir === 'asc'
          ? 'desc'
          : 'asc',
    });
  }
  const [filterAuthorId, setFilterAuthorId] = useState<string>('');
  const [filterAttendance, setFilterAttendance] = useState<'' | AttendanceType>(
    '',
  );

  const { handleClearDraft } = useWorklogDraftAutosave(fields, setFormError);

  const handleUploadImageFile = (file: File): Promise<string> =>
    uploadWorklogImage(file, {
      ticketId,
      queryClient,
      setIsUploadingImage,
      setUploadError,
    });

  const computedMinutes = Math.round(
    (new Date(toISO(day, endTimeOfDay)).getTime() -
      new Date(toISO(day, startTimeOfDay)).getTime()) /
      60000,
  );

  const {
    totalMinutes,
    billableMinutes,
    nonBillableMinutes,
    uniqueAgentsCount,
    authorOptions,
    visibleWorklogs,
    visibleTotalMinutes,
    visibleTotalValue,
    allRowsExpanded,
  } = summarizeWorklogs(worklogs, {
    filterAuthorId,
    filterAttendance,
    ...visibleOrder,
    expandedRows,
  });

  const toggleRow = (id: string) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExpandAll = () => {
    if (allRowsExpanded) {
      setExpandedRows({});
      return;
    }
    setExpandedRows(
      Object.fromEntries(visibleWorklogs.map((wl) => [wl.id, true])),
    );
  };

  const executeSubmit = createWorklogSubmit({
    fields,
    setFormError,
    setApprovalNotice,
    createMutation,
    finalNextStage,
    isAdmin,
    canViewValues,
    computedMinutes,
    setIsModalOpen,
    uploadAttachments: (worklogId, files) =>
      uploadWorklogAttachments(files, { ticketId, worklogId, queryClient }),
    setAttachmentWarnings,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSubmit('NORMAL');
  };

  const handleDelete = async (worklogId: string) => {
    if (window.confirm('Deseja realmente remover este apontamento de horas?')) {
      try {
        await deleteMutation.mutateAsync(worklogId);
      } catch {
        alert('Falha ao remover o apontamento.');
      }
    }
  };

  const handleSetDuration = (durationMinutes: number) => {
    setEndTimeOfDay(addMinutesToTime(startTimeOfDay, durationMinutes));
  };

  const handleExtendEnd = (addedMinutes: number) => {
    setEndTimeOfDay((prev) => addMinutesToTime(prev, addedMinutes));
  };

  return (
    <div className="space-y-4" data-testid="ticket-worklogs-section">
      {/* 4 Summary KPI Cards (TiFlux / Aponta parity) */}
      <TicketWorklogsSummaryCards
        uniqueAgentsCount={uniqueAgentsCount}
        totalMinutes={totalMinutes}
        worklogs={worklogs}
      />

      {/* Main Apontamentos Panel */}
      <section className="space-y-4 bg-white rounded-control border border-gray-200 p-5 shadow-xs">
        <TicketWorklogsHeader
          timerSeconds={timerSeconds}
          timerActive={timerActive}
          timerPaused={timerPaused}
          handleStartTimer={handleStartTimer}
          handleResumeTimer={handleResumeTimer}
          handlePauseTimer={handlePauseTimer}
          handleStopTimer={handleStopTimer}
          handleCancelTimer={handleCancelTimer}
          contractId={contractId}
          setFormError={setFormError}
          setIsModalOpen={setIsModalOpen}
          worklogs={worklogs}
          totalMinutes={totalMinutes}
          billableMinutes={billableMinutes}
          nonBillableMinutes={nonBillableMinutes}
          running={running}
          applyPreToForm={applyPreToForm}
        />

        {/* Creation Form Modal (TiFlux Modal Parity) */}
        <TicketWorklogFormModal
          fields={fields}
          isModalOpen={isModalOpen}
          setIsModalOpen={setIsModalOpen}
          user={user}
          handleSubmit={handleSubmit}
          handleClearDraft={handleClearDraft}
          formError={formError}
          computedMinutes={computedMinutes}
          handleSetDuration={handleSetDuration}
          handleExtendEnd={handleExtendEnd}
          nextStages={nextStages}
          isAdmin={isAdmin}
          agents={agents}
          canSeeValuation={canSeeValuation}
          canViewValues={canViewValues}
          ticketId={ticketId}
          handleUploadImageFile={handleUploadImageFile}
          createMutation={createMutation}
          finalNextStage={finalNextStage}
          executeSubmit={executeSubmit}
          effectivePermissions={effectivePermissions}
        />

        {preAppointments.length > 0 && (
          <TicketWorklogsPreAppointments
            preAppointments={preAppointments}
            pagedPreAppointments={pagedPreAppointments}
            prePage={prePage}
            preTotalPages={preTotalPages}
            setPrePage={setPrePage}
            running={running}
            timerPaused={timerPaused}
            handleResumeTimer={handleResumeTimer}
            handlePauseTimer={handlePauseTimer}
            handleOpenFromPre={handleOpenFromPre}
            handleCancelTimer={handleCancelTimer}
            user={user}
          />
        )}

        {/* Worklogs Table / List Header Controls */}
        <TicketWorklogsHistoryToolbar
          worklogs={worklogs}
          filterAuthorId={filterAuthorId}
          setFilterAuthorId={setFilterAuthorId}
          filterAttendance={filterAttendance}
          setFilterAttendance={setFilterAttendance}
          authorOptions={authorOptions}
          toggleExpandAll={toggleExpandAll}
          allRowsExpanded={allRowsExpanded}
        />

        {attachmentWarnings.length > 0 && (
          <EzAlert variant="warning" onClose={() => setAttachmentWarnings([])}>
            Apontamento salvo. {attachmentWarnings.join(' ')}
          </EzAlert>
        )}

        {/* Worklogs Table */}
        <TicketWorklogsHistory
          approvalNotice={approvalNotice}
          setApprovalNotice={setApprovalNotice}
          isLoading={isLoading}
          isError={isError}
          worklogs={worklogs}
          order={{ ...visibleOrder, onSort: sortHistory }}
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
      </section>
    </div>
  );
}

export default TicketWorklogs;
