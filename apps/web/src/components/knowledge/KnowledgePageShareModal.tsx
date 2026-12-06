// Diálogo de compartilhamento do artigo privado (issue 662).
import { EzButton, EzCheck, EzModal, EzMultiSelect } from '../ds';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';
import type { KnowledgeSharingSources } from './useKnowledgeSharingSources';

export function KnowledgePageShareModal({
  isShareModalOpen,
  setIsShareModalOpen,
  agentGroupIds,
  setAgentGroupIds,
  organizationIds,
  setOrganizationIds,
  autoShareWithNewOrganizations,
  setAutoShareWithNewOrganizations,
  agentGroupOptions,
  organizationOptions,
}: Pick<
  KnowledgeArticleFormState,
  | 'isShareModalOpen'
  | 'setIsShareModalOpen'
  | 'agentGroupIds'
  | 'setAgentGroupIds'
  | 'organizationIds'
  | 'setOrganizationIds'
  | 'autoShareWithNewOrganizations'
  | 'setAutoShareWithNewOrganizations'
> &
  Pick<KnowledgeSharingSources, 'agentGroupOptions' | 'organizationOptions'>) {
  return (
    <EzModal
      isOpen={isShareModalOpen}
      onClose={() => setIsShareModalOpen(false)}
      title="Compartilhar artigo"
      maxWidth="md"
      footer={
        <EzButton type="button" onClick={() => setIsShareModalOpen(false)}>
          Concluído
        </EzButton>
      }
    >
      <div className="space-y-4">
        <EzMultiSelect
          id="article-agent-groups"
          label="Grupos de atendentes"
          value={agentGroupIds}
          onChange={(values) => setAgentGroupIds(values as string[])}
          options={agentGroupOptions}
          placeholder="Selecione os grupos de atendentes..."
        />
        <EzMultiSelect
          id="article-organizations"
          label="Clientes"
          value={organizationIds}
          onChange={(values) => setOrganizationIds(values as string[])}
          options={organizationOptions}
          placeholder="Selecione os clientes..."
        />
        <EzCheck
          id="article-auto-share"
          label="Adicionar novos clientes automaticamente"
          checked={autoShareWithNewOrganizations}
          onChange={(e) => setAutoShareWithNewOrganizations(e.target.checked)}
        />
      </div>
    </EzModal>
  );
}
