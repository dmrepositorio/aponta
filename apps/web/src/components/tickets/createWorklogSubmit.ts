// Validação e envio do apontamento, com a limpeza do formulário depois de salvar (issue 674). Sem hooks:
// o `TicketWorklogs` cria a função a cada render, como antes, e o corpo é o mesmo.
import type { useCreateWorklog } from '../../hooks/useWorklogs';
import { addMinutesToTime } from '../../lib/brasiliaTime';
import { isBlankRichText } from './RichContentView';
import { toISO, todayStr, type WorklogNextStage } from './ticketWorklogsFormat';
import type { WorklogFormFields } from './useWorklogFormFields';

interface WorklogSubmitContext {
  fields: WorklogFormFields;
  setFormError: (message: string | null) => void;
  setApprovalNotice: (message: string | null) => void;
  createMutation: ReturnType<typeof useCreateWorklog>;
  finalNextStage: WorklogNextStage | undefined;
  isAdmin: boolean;
  canViewValues: boolean;
  computedMinutes: number;
  setIsModalOpen: (open: boolean) => void;
  uploadAttachments: (worklogId: string, files: File[]) => Promise<string[]>;
  setAttachmentWarnings: (warnings: string[]) => void;
}

export function createWorklogSubmit(ctx: WorklogSubmitContext) {
  const { setFormError, setApprovalNotice, createMutation } = ctx;
  const { finalNextStage, isAdmin, canViewValues } = ctx;
  const { computedMinutes, setIsModalOpen } = ctx;
  const { uploadAttachments, setAttachmentWarnings } = ctx;
  const { attachmentFiles, setAttachmentFiles } = ctx.fields;
  const { description, eligibleContracts, contractId } = ctx.fields;
  const { valuationType, bonusReason, manualValue } = ctx.fields;
  const { nextStageId, day, startTimeOfDay } = ctx.fields;
  const { endTimeOfDay, attendanceType, preAppointmentId } = ctx.fields;
  const { sendAsReply, selectedAuthorId, draftStorageKey } = ctx.fields;
  const { setHasDraftLoaded, setPreAppointmentId, setBonusReason } = ctx.fields;
  const { setStartTimeOfDay, setEndTimeOfDay, setDescription } = ctx.fields;
  const { setManualValue, setSendAsReply, setDay } = ctx.fields;
  const { setAttendanceType, setBillable, setValuationType } = ctx.fields;
  const { setContractId, setNextStageId, setSelectedAuthorId } = ctx.fields;

  return async (
    mode: 'NORMAL' | 'CLOSE_TICKET' | 'SAVE_AND_NEW' = 'NORMAL',
  ) => {
    setFormError(null);

    if (isBlankRichText(description)) {
      setFormError('Por favor, descreva as atividades executadas.');
      return;
    }

    if (!Number.isFinite(computedMinutes) || computedMinutes <= 0) {
      setFormError(
        'O horário de término deve ser posterior ao horário de início.',
      );
      return;
    }

    let parsedManualValue: number | undefined;
    const eligibilityResult = await eligibleContracts.refetch();
    const currentEligible = eligibilityResult.isError
      ? undefined
      : eligibilityResult.data;
    const selectedContract =
      contractId ||
      (currentEligible?.length === 1 ? currentEligible[0].id : '');
    if (
      !selectedContract ||
      !currentEligible?.some((contract) => contract.id === selectedContract)
    ) {
      setFormError(
        'Lançamento bloqueado: selecione um contrato aprovado, vigente e vinculado à empresa e à mesa.',
      );
      return;
    }
    if (['GUARANTEE', 'BONUS'].includes(valuationType) && !bonusReason.trim()) {
      setFormError('Informe o motivo da garantia ou bonificação.');
      return;
    }
    if (valuationType === 'MANUAL') {
      parsedManualValue = Number(manualValue);
      if (
        !isAdmin ||
        !canViewValues ||
        !manualValue.trim() ||
        !Number.isFinite(parsedManualValue) ||
        parsedManualValue < 0
      ) {
        setFormError('Informe um valor manual válido.');
        return;
      }
    }

    const effectiveNextStageId =
      mode === 'CLOSE_TICKET' ? finalNextStage?.id : nextStageId || undefined;

    try {
      setApprovalNotice(null);
      setAttachmentWarnings([]);
      const saved = await createMutation.mutateAsync({
        startTime: toISO(day, startTimeOfDay),
        endTime: toISO(day, endTimeOfDay),
        attendanceType,
        description: description.trim() || description,
        billable: !['GUARANTEE', 'BONUS'].includes(valuationType),
        valuationType,
        contractId: selectedContract,
        ...(preAppointmentId ? { preAppointmentId } : {}),
        ...(['GUARANTEE', 'BONUS'].includes(valuationType)
          ? { bonusReason: bonusReason.trim() }
          : {}),
        ...(valuationType === 'MANUAL' ? { value: parsedManualValue } : {}),
        ...(effectiveNextStageId ? { nextStageId: effectiveNextStageId } : {}),
        ...(sendAsReply ? { sendAsReply: true } : {}),
        ...(isAdmin && selectedAuthorId ? { authorId: selectedAuthorId } : {}),
      });

      if (saved?.approvalStatus === 'PENDING')
        setApprovalNotice(saved.approvalReason ?? '');
      if (attachmentFiles.length > 0) {
        setAttachmentWarnings(
          await uploadAttachments(saved.id, attachmentFiles),
        );
        setAttachmentFiles([]);
      }
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
      setHasDraftLoaded(false);
      setPreAppointmentId('');
      setBonusReason('');

      if (mode === 'SAVE_AND_NEW') {
        const nextStart = endTimeOfDay;
        const nextEnd = addMinutesToTime(nextStart, 30);
        setStartTimeOfDay(nextStart);
        setEndTimeOfDay(nextEnd);
        setDescription('');
        setManualValue('');
        setSendAsReply(false);
      } else {
        setDescription('');
        setDay(todayStr());
        setStartTimeOfDay('08:00');
        setEndTimeOfDay('08:30');
        setAttendanceType('REMOTE');
        setBillable(true);
        setValuationType('CONTRACT');
        setContractId('');
        setManualValue('');
        setNextStageId('');
        setSendAsReply(false);
        setSelectedAuthorId('');
        setIsModalOpen(false);
      }
    } catch (error) {
      const message = (
        error as { response?: { data?: { message?: string | string[] } } }
      )?.response?.data?.message;
      setFormError(
        Array.isArray(message)
          ? message.join('. ')
          : message || 'Falha ao registrar o apontamento. Tente novamente.',
      );
    }
  };
}
