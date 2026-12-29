// Linha 2 do formulário de apontamento: deslocamento, próximo estágio e técnico ou cobrança (issue 674).
import { EzComboBox } from '../ds';
import type { WorklogAuthUser, WorklogNextStage } from './ticketWorklogsFormat';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormAssignment({
  nextStageId,
  setNextStageId,
  nextStages,
  isAdmin,
  selectedAuthorId,
  setSelectedAuthorId,
  user,
  agents,
  valuationType,
  setBillable,
}: Pick<
  WorklogFormFields,
  | 'nextStageId'
  | 'setNextStageId'
  | 'selectedAuthorId'
  | 'setSelectedAuthorId'
  | 'valuationType'
  | 'setBillable'
> & {
  nextStages: WorklogNextStage[];
  isAdmin: boolean;
  user: WorklogAuthUser;
  agents: { id: string; name: string }[];
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      <EzComboBox
        id="worklog-displacement"
        className="[&_label]:text-gray-600"
        label="Deslocamento"
        disabled
      >
        <option value="">Nenhum</option>
      </EzComboBox>

      <EzComboBox
        id="worklog-next-stage"
        data-testid="worklog-next-stage-select"
        label="Próximo Estágio"
        value={nextStageId}
        onChange={(e) => setNextStageId(e.target.value)}
      >
        <option value="">Não alterar</option>
        {nextStages.map((stage) => (
          <option key={stage.id} value={stage.id}>
            {stage.name}
          </option>
        ))}
      </EzComboBox>

      {isAdmin ? (
        <EzComboBox
          id="worklog-author"
          data-testid="worklog-author-select"
          label="Técnico Responsável"
          value={selectedAuthorId}
          onChange={(e) => setSelectedAuthorId(e.target.value)}
        >
          <option value="">Eu mesmo ({user?.email})</option>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.name}
            </option>
          ))}
        </EzComboBox>
      ) : (
        <div className="space-y-1">
          <label className="text-[12px] font-medium text-gray-700 block">
            Tipo de Cobrança
          </label>
          <div className="pt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-gray-700">
              <input
                type="checkbox"
                data-testid="worklog-billable-checkbox"
                checked={!['GUARANTEE', 'BONUS'].includes(valuationType)}
                disabled
                onChange={(e) => setBillable(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
              />
              <span>Faturável ao cliente</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
