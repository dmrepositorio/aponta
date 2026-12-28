// Salvamento automático do rascunho a cada mudança e o "Descartar rascunho" (issue 674). Chamado no
// mesmo ponto em que o efeito estava, depois dos estados da lista.
import { useEffect } from 'react';
import { isBlankRichText } from './RichContentView';
import { todayStr } from './ticketWorklogsFormat';
import type { WorklogFormFields } from './useWorklogFormFields';

export function useWorklogDraftAutosave(
  fields: WorklogFormFields,
  setFormError: (message: string | null) => void,
) {
  const { draftStorageKey, day, startTimeOfDay, endTimeOfDay } = fields;
  const { attendanceType, description, billable, selectedValuationType } =
    fields;
  const { contractId, manualValue, bonusReason, preAppointmentId } = fields;
  const { nextStageId, sendAsReply, selectedAuthorId, setDescription } = fields;
  const { setDay, setStartTimeOfDay, setEndTimeOfDay, setAttendanceType } =
    fields;
  const { setBillable, setValuationType, setManualValue, setBonusReason } =
    fields;
  const { setContractId, setPreAppointmentId, setNextStageId, setSendAsReply } =
    fields;
  const { setSelectedAuthorId, setHasDraftLoaded } = fields;

  // Auto-save draft on every change, including close via X / overlay / refresh.
  useEffect(() => {
    const hasMeaningfulChanges = Boolean(
      !isBlankRichText(description) ||
      manualValue.trim() ||
      contractId ||
      nextStageId ||
      sendAsReply ||
      selectedAuthorId ||
      attendanceType !== 'REMOTE' ||
      selectedValuationType !== 'CONTRACT' ||
      startTimeOfDay !== '08:00' ||
      endTimeOfDay !== '08:30' ||
      day !== todayStr(),
    );

    if (!hasMeaningfulChanges) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
      return;
    }

    try {
      const draft = {
        day,
        startTimeOfDay,
        endTimeOfDay,
        attendanceType,
        description,
        billable,
        valuationType: selectedValuationType,
        contractId,
        manualValue,
        bonusReason,
        preAppointmentId,
        nextStageId,
        sendAsReply,
        selectedAuthorId,
      };
      localStorage.setItem(draftStorageKey, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [
    draftStorageKey,
    day,
    startTimeOfDay,
    endTimeOfDay,
    attendanceType,
    description,
    billable,
    selectedValuationType,
    contractId,
    manualValue,
    bonusReason,
    preAppointmentId,
    nextStageId,
    sendAsReply,
    selectedAuthorId,
  ]);

  const handleClearDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    fields.setAttachmentFiles([]);
    setDescription('');
    setDay(todayStr());
    setStartTimeOfDay('08:00');
    setEndTimeOfDay('08:30');
    setAttendanceType('REMOTE');
    setBillable(true);
    setValuationType('CONTRACT');
    setManualValue('');
    setBonusReason('');
    setContractId('');
    setPreAppointmentId('');
    setNextStageId('');
    setSendAsReply(false);
    setSelectedAuthorId('');
    setHasDraftLoaded(false);
    setFormError(null);
  };

  return { handleClearDraft };
}
