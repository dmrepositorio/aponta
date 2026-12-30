// Modal do formulário de apontamento (TiFlux Modal Parity): quem aponta, rascunho, erro, as seções,
// "Enviar também como resposta" e os botões (issue 674).
import type { useEffectivePermissions } from '../../hooks/usePermissions';
import type { useCreateWorklog } from '../../hooks/useWorklogs';
import { CommercialTicketContext } from '../contracts/CommercialTicketContext';
import { EzAlert, EzModal } from '../ds';
import type { createWorklogSubmit } from './createWorklogSubmit';
import type { WorklogAuthUser, WorklogNextStage } from './ticketWorklogsFormat';
import { TicketWorklogFormActions } from './TicketWorklogFormActions';
import { TicketWorklogFormAttachments } from './TicketWorklogFormAttachments';
import { TicketWorklogFormAssignment } from './TicketWorklogFormAssignment';
import { TicketWorklogFormContract } from './TicketWorklogFormContract';
import { TicketWorklogFormDescription } from './TicketWorklogFormDescription';
import { TicketWorklogFormDraftAlert } from './TicketWorklogFormDraftAlert';
import { TicketWorklogFormSchedule } from './TicketWorklogFormSchedule';
import { TicketWorklogFormValuation } from './TicketWorklogFormValuation';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormModal({
  fields,
  isModalOpen,
  setIsModalOpen,
  user,
  handleSubmit,
  handleClearDraft,
  formError,
  computedMinutes,
  handleSetDuration,
  handleExtendEnd,
  nextStages,
  isAdmin,
  agents,
  canSeeValuation,
  canViewValues,
  ticketId,
  handleUploadImageFile,
  createMutation,
  finalNextStage,
  executeSubmit,
  effectivePermissions,
}: {
  fields: WorklogFormFields;
  isModalOpen: boolean;
  setIsModalOpen: (open: boolean) => void;
  user: WorklogAuthUser;
  handleSubmit: (e: React.FormEvent) => Promise<void>;
  handleClearDraft: () => void;
  formError: string | null;
  computedMinutes: number;
  handleSetDuration: (durationMinutes: number) => void;
  handleExtendEnd: (addedMinutes: number) => void;
  nextStages: WorklogNextStage[];
  isAdmin: boolean;
  agents: { id: string; name: string }[];
  canSeeValuation: boolean;
  canViewValues: boolean;
  ticketId: string;
  handleUploadImageFile: (file: File) => Promise<string>;
  createMutation: ReturnType<typeof useCreateWorklog>;
  finalNextStage: WorklogNextStage | undefined;
  executeSubmit: ReturnType<typeof createWorklogSubmit>;
  effectivePermissions: ReturnType<typeof useEffectivePermissions>;
}) {
  const { hasDraftLoaded, sendAsReply, setSendAsReply } = fields;

  return (
    <EzModal
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      title={
        <div className="flex items-center gap-2.5 text-[14px] font-normal text-gray-700">
          <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-[12px] shrink-0">
            {(user?.email?.[0] || 'U').toUpperCase()}
          </div>
          <div className="min-w-0 flex items-center gap-x-1.5 flex-wrap [overflow-wrap:anywhere]">
            <span className="text-gray-500">Você está apontando como:</span>
            <span className="font-semibold text-gray-900">
              {user?.name || user?.email || 'Atendente'}
            </span>
            {user?.name && user.email && (
              <span className="text-gray-600 text-xs">({user.email})</span>
            )}
          </div>
        </div>
      }
      maxWidth="5xl"
      className="sm:max-h-[92vh]"
    >
      {/* A regularização tem envio próprio. Aninhar os formulários recarrega o chamado. */}
      <CommercialTicketContext ticketId={ticketId} isAdmin={isAdmin} />
      <form
        onSubmit={handleSubmit}
        className="space-y-4 pt-1"
        data-testid="worklog-form"
      >
        {hasDraftLoaded && (
          <TicketWorklogFormDraftAlert handleClearDraft={handleClearDraft} />
        )}

        {formError && (
          <EzAlert variant="error" className="py-2 text-[12px]">
            {formError}
          </EzAlert>
        )}

        {/* Row 1: Dia, Horário, Atendimento */}
        <TicketWorklogFormSchedule
          {...fields}
          computedMinutes={computedMinutes}
          handleSetDuration={handleSetDuration}
          handleExtendEnd={handleExtendEnd}
        />

        {fields.startTimeOfDay &&
          fields.endTimeOfDay &&
          computedMinutes <= 0 && (
            <p role="alert" className="text-sm text-red-700">
              Informe um término depois do início.
            </p>
          )}

        {/* Row 2: Deslocamento, Próximo Estágio, Técnico Responsável (se admin) */}
        <TicketWorklogFormAssignment
          {...fields}
          nextStages={nextStages}
          isAdmin={isAdmin}
          user={user}
          agents={agents}
        />

        {/* Row 3: Valorização e Cobrança */}
        <TicketWorklogFormValuation
          {...fields}
          canSeeValuation={canSeeValuation}
          isAdmin={isAdmin}
          canViewValues={canViewValues}
        />
        <TicketWorklogFormContract {...fields} />
        {/* Row 4: Descrição */}
        <TicketWorklogFormDescription
          {...fields}
          handleUploadImageFile={handleUploadImageFile}
        />

        <TicketWorklogFormAttachments
          ticketId={ticketId}
          attachments={fields.attachments}
          setAttachments={fields.setAttachments}
        />

        {/* Checkbox: Enviar também como resposta */}
        <div className="pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-gray-700">
            <input
              type="checkbox"
              data-testid="worklog-send-as-reply-checkbox"
              checked={sendAsReply}
              onChange={(e) => setSendAsReply(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
            />
            <span>Enviar apontamento também como resposta</span>
          </label>
        </div>

        {/* Action buttons (DS / Storybook EzButton) */}
        <TicketWorklogFormActions
          createMutation={createMutation}
          finalNextStage={finalNextStage}
          executeSubmit={executeSubmit}
          canSeeValuation={canSeeValuation}
          effectivePermissions={effectivePermissions}
        />
      </form>
    </EzModal>
  );
}
