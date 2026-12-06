// Tipo de acesso do artigo e o resumo do compartilhamento (issue 662).
import { EzButton, EzComboBox, EzTag } from '../ds';
import type { ArticleVisibility } from './knowledgePageCommon';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';

/** "1 grupo, 2 clientes": resumo do compartilhamento escolhido (vazio quando nada foi escolhido). */
function sharingSummary(groupCount: number, organizationCount: number): string {
  const parts: string[] = [];
  if (groupCount > 0)
    parts.push(`${groupCount} ${groupCount === 1 ? 'grupo' : 'grupos'}`);
  if (organizationCount > 0) {
    parts.push(
      `${organizationCount} ${organizationCount === 1 ? 'cliente' : 'clientes'}`,
    );
  }
  return parts.join(', ');
}

export function KnowledgePageVisibilityField({
  visibility,
  setVisibility,
  setIsShareModalOpen,
  agentGroupIds,
  organizationIds,
}: Pick<
  KnowledgeArticleFormState,
  | 'visibility'
  | 'setVisibility'
  | 'setIsShareModalOpen'
  | 'agentGroupIds'
  | 'organizationIds'
>) {
  return (
    <div className="flex items-end gap-3">
      <div className="w-[220px]">
        <EzComboBox
          id="article-visibility"
          label="Tipo de acesso"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as ArticleVisibility)}
        >
          <option value="PUBLIC">Público</option>
          <option value="PRIVATE">Privado</option>
        </EzComboBox>
      </div>
      {visibility === 'PRIVATE' && (
        <>
          <EzButton
            type="button"
            variant="secondary"
            onClick={() => setIsShareModalOpen(true)}
          >
            Compartilhar
          </EzButton>
          {sharingSummary(agentGroupIds.length, organizationIds.length) && (
            <EzTag
              variant="gray"
              label={sharingSummary(
                agentGroupIds.length,
                organizationIds.length,
              )}
              className="mb-2"
            />
          )}
        </>
      )}
    </div>
  );
}
