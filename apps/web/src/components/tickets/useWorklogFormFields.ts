// Campos do formulário de apontamento, com o rascunho guardado no navegador por chamado (issue 674).
// Saiu do `TicketWorklogs` no mesmo ponto da ordem dos hooks (depois da consulta dos agentes).
import { useState } from 'react';
import type { useEffectivePermissions } from '../../hooks/usePermissions';
import {
  useWorklogContracts,
  type AttendanceType,
  type LinkedAttachment,
  type ValuationType,
} from '../../hooks/useWorklogs';
import { toISO, todayStr } from './ticketWorklogsFormat';

export type WorklogFormFields = ReturnType<typeof useWorklogFormFields>;

export function useWorklogFormFields({
  ticketId,
  isAdmin,
  canSeeValuation,
  canViewValues,
  effectivePermissions,
  canEditStart,
  isModalOpen,
}: {
  ticketId: string;
  isAdmin: boolean;
  canSeeValuation: boolean;
  canViewValues: boolean;
  effectivePermissions: ReturnType<typeof useEffectivePermissions>;
  canEditStart: boolean;
  isModalOpen: boolean;
}) {
  // Draft persistence in localStorage per ticket
  const draftStorageKey = `aponta_worklog_draft_${ticketId}`;
  const initialDraft = (() => {
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return null;
  })();

  const [day, setDay] = useState<string>(initialDraft?.day || todayStr());
  const [startTimeOfDay, setStartTimeOfDay] = useState<string>(
    initialDraft?.startTimeOfDay || '08:00',
  );
  const [endTimeOfDay, setEndTimeOfDay] = useState<string>(
    initialDraft?.endTimeOfDay || '08:30',
  );
  const [attendanceType, setAttendanceType] = useState<AttendanceType>(
    initialDraft?.attendanceType || 'REMOTE',
  );
  const [description, setDescription] = useState<string>(
    initialDraft?.description || '',
  );
  const [billable, setBillable] = useState<boolean>(
    initialDraft?.valuationType === 'GUARANTEE'
      ? false
      : initialDraft?.billable !== undefined
        ? initialDraft.billable
        : true,
  );
  const [selectedValuationType, setValuationType] = useState<ValuationType>(
    ['MANUAL', 'BONUS'].includes(initialDraft?.valuationType) && !isAdmin
      ? 'CONTRACT'
      : initialDraft?.valuationType || 'CONTRACT',
  );
  // DMTE-463: fonte única do tipo efetivo. Sem a permissão confirmada (inclusive
  // enquanto carrega ou se a consulta falhar) vale CONTRACT na tela e no envio;
  // o rascunho guarda a escolha e ela volta quando a permissão chega.
  // DMTE-479: valor manual também exige a permissão; o rascunho MANUAL de um
  // ADMIN sem ela vale CONTRACT em vez de travar o envio. Enquanto a permissão
  // carrega, MANUAL fica e o envio é barrado pela validação do valor.
  const valuationType: ValuationType =
    canSeeValuation &&
    (selectedValuationType !== 'MANUAL' ||
      canViewValues ||
      effectivePermissions.isLoading)
      ? selectedValuationType
      : 'CONTRACT';
  const [manualValue, setManualValue] = useState<string>(
    isAdmin ? initialDraft?.manualValue || '' : '',
  );
  const [contractId, setContractId] = useState<string>(
    initialDraft?.contractId || '',
  );
  const [preAppointmentId, setPreAppointmentId] = useState<string>(
    initialDraft?.preAppointmentId || '',
  );
  /** DMTE-462: sem a permissão, o que veio do cronômetro mantém os horários dele; o manual vale pela agenda, no servidor. */
  const lockedToTimer = !canEditStart && Boolean(preAppointmentId);
  const [bonusReason, setBonusReason] = useState<string>(
    initialDraft?.bonusReason || '',
  );
  const eligibleContracts = useWorklogContracts(
    ticketId,
    day && startTimeOfDay ? toISO(day, startTimeOfDay) : '',
    day && endTimeOfDay ? toISO(day, endTimeOfDay) : '',
    isModalOpen && endTimeOfDay > startTimeOfDay,
  );
  const [nextStageId, setNextStageId] = useState<string>(
    initialDraft?.nextStageId || '',
  );
  const [sendAsReply, setSendAsReply] = useState<boolean>(
    initialDraft?.sendAsReply !== undefined ? initialDraft.sendAsReply : false,
  );
  const [selectedAuthorId, setSelectedAuthorId] = useState<string>(
    initialDraft?.selectedAuthorId || '',
  );
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Issue 732: arquivos já enviados ao chamado, à espera do salvamento do apontamento.
  const [attachments, setAttachments] = useState<LinkedAttachment[]>([]);
  const [hasDraftLoaded, setHasDraftLoaded] = useState<boolean>(
    Boolean(
      initialDraft &&
      (initialDraft.description ||
        initialDraft.manualValue ||
        initialDraft.nextStageId ||
        initialDraft.sendAsReply ||
        initialDraft.startTimeOfDay !== '08:00' ||
        initialDraft.endTimeOfDay !== '08:30'),
    ),
  );

  return {
    draftStorageKey,
    day,
    setDay,
    startTimeOfDay,
    setStartTimeOfDay,
    endTimeOfDay,
    setEndTimeOfDay,
    attendanceType,
    setAttendanceType,
    description,
    setDescription,
    billable,
    setBillable,
    selectedValuationType,
    setValuationType,
    valuationType,
    manualValue,
    setManualValue,
    contractId,
    setContractId,
    preAppointmentId,
    setPreAppointmentId,
    lockedToTimer,
    bonusReason,
    setBonusReason,
    eligibleContracts,
    nextStageId,
    setNextStageId,
    sendAsReply,
    setSendAsReply,
    selectedAuthorId,
    setSelectedAuthorId,
    isUploadingImage,
    setIsUploadingImage,
    uploadError,
    setUploadError,
    attachments,
    setAttachments,
    hasDraftLoaded,
    setHasDraftLoaded,
  };
}
