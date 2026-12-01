import type { Dispatch, SetStateAction } from 'react';
import { EzButton, EzCheck, EzTextArea, EzTextInput } from '../ds';
import type { useUpdateTechnicalGroup } from '../../hooks/useTechnicalGroups';
import type {
  InfoDraft,
  TechnicalGroupsRunMutation,
} from './technicalGroupsCommon';

// Aba Informações do detalhe do grupo (issue 643). O rascunho (`edits`), o `dirty` e a
// mutação ficam no detalhe, que avisa a página do rascunho sujo e o descarta quando o
// servidor muda; a aba só mostra e edita por props.
export function TechnicalGroupsDetailInfoTab({
  draft,
  setEdits,
  dirty,
  updateMutation,
  run,
}: {
  draft: InfoDraft;
  setEdits: Dispatch<SetStateAction<InfoDraft | null>>;
  dirty: boolean;
  updateMutation: ReturnType<typeof useUpdateTechnicalGroup>;
  run: TechnicalGroupsRunMutation;
}) {
  return (
    <div className="space-y-4">
      <EzTextInput
        id="tg-detail-name"
        label="Nome"
        value={draft.name}
        onChange={(e) => setEdits({ ...draft, name: e.target.value })}
      />
      <EzTextArea
        id="tg-detail-description"
        label="Descrição"
        value={draft.description}
        onChange={(e) => setEdits({ ...draft, description: e.target.value })}
      />
      <EzCheck
        id="tg-daily-worklog"
        label="Enviar e-mail diário de apontamentos"
        checked={draft.dailyWorklogEmailEnabled}
        onChange={(e) =>
          setEdits({ ...draft, dailyWorklogEmailEnabled: e.target.checked })
        }
      />
      <EzCheck
        id="tg-schedule-enabled"
        label="Agenda habilitada"
        checked={draft.scheduleEnabled}
        onChange={(e) =>
          setEdits({ ...draft, scheduleEnabled: e.target.checked })
        }
      />
      <div className="flex items-center justify-end gap-3">
        {dirty && (
          <span className="text-[12px] font-medium text-gray-600">
            Alterações não salvas
          </span>
        )}
        <EzButton
          size="small"
          disabled={!dirty}
          loading={updateMutation.isPending}
          onClick={() => run(updateMutation, draft, 'Grupo salvo')}
        >
          Salvar
        </EzButton>
      </div>
    </div>
  );
}
