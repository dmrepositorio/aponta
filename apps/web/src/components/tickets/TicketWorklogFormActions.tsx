// Botões do formulário: salvar e fechar o ticket, salvar e criar outro, e salvar (issue 674).
import type { useEffectivePermissions } from '../../hooks/usePermissions';
import type { useCreateWorklog } from '../../hooks/useWorklogs';
import { EzButton } from '../ds';
import type { createWorklogSubmit } from './createWorklogSubmit';
import type { WorklogNextStage } from './ticketWorklogsFormat';

export function TicketWorklogFormActions({
  createMutation,
  finalNextStage,
  executeSubmit,
  canSeeValuation,
  effectivePermissions,
}: {
  createMutation: ReturnType<typeof useCreateWorklog>;
  finalNextStage: WorklogNextStage | undefined;
  executeSubmit: ReturnType<typeof createWorklogSubmit>;
  canSeeValuation: boolean;
  effectivePermissions: ReturnType<typeof useEffectivePermissions>;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
      <EzButton
        type="button"
        data-testid="worklog-submit-close-button"
        variant="tertiary"
        size="small"
        disabled={createMutation.isPending || !finalNextStage}
        title={
          finalNextStage
            ? undefined
            : 'Nenhum estágio de encerramento está acessível a partir do estágio atual desta mesa.'
        }
        label="Salvar e fechar ticket"
        onClick={() => executeSubmit('CLOSE_TICKET')}
      />
      <EzButton
        type="button"
        data-testid="worklog-submit-new-button"
        variant="secondary"
        size="small"
        disabled={createMutation.isPending}
        label="Salvar e criar novo apontamento"
        onClick={() => executeSubmit('SAVE_AND_NEW')}
      />
      <EzButton
        type="submit"
        data-testid="worklog-submit-button"
        size="small"
        disabled={
          createMutation.isPending ||
          (!canSeeValuation && effectivePermissions.isLoading)
        }
        label={createMutation.isPending ? 'Salvando…' : 'Salvar'}
      />
    </div>
  );
}
