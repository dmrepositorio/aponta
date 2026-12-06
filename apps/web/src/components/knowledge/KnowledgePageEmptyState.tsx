// Lista vazia: sem resultado para a busca ou pasta sem artigos (issue 662).
import { EzButton, EzEmptyCard } from '../ds';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';

export function KnowledgePageEmptyState({
  hasFilters,
  clearFilters,
  canAuthor,
  isFormOpen,
  openNewForm,
}: Pick<KnowledgeArticleFormState, 'isFormOpen' | 'openNewForm'> & {
  hasFilters: boolean;
  clearFilters: () => void;
  canAuthor: boolean;
}) {
  return hasFilters ? (
    <EzEmptyCard
      title="Nenhum artigo encontrado para a busca atual."
      action={
        <EzButton
          type="button"
          variant="secondary"
          size="small"
          onClick={clearFilters}
        >
          Limpar busca e filtros
        </EzButton>
      }
    />
  ) : (
    <EzEmptyCard
      title="Esta pasta ainda não tem artigos."
      description={
        canAuthor ? undefined : 'Quando houver artigos, eles aparecem aqui.'
      }
      action={
        canAuthor && !isFormOpen ? (
          <EzButton type="button" size="small" onClick={openNewForm}>
            + Novo artigo
          </EzButton>
        ) : undefined
      }
    />
  );
}
