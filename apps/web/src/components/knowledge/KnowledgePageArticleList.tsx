// Área da lista: carregando, aviso de lista desatualizada, contagem, artigos e erro (issue 662).
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { UseMutationResult } from '@tanstack/react-query';
import { EzAlert, EzButton, EzSpinner } from '../ds';
import { KnowledgeArticleCard } from './KnowledgeArticleCard';
import type { Article } from './knowledgePageCommon';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';
import type { KnowledgeArticleQueriesState } from './useKnowledgeArticleQueries';
import type { KnowledgeUrlState } from './useKnowledgeUrlState';

export function KnowledgePageArticleList({
  isLoading,
  isError,
  hasCachedList,
  refetch,
  listTopRef,
  totalArticles,
  viewMode,
  isPlaceholderData,
  pagedArticles,
  selectedTags,
  toggleTag,
  canAuthor,
  canDelete,
  openEditForm,
  deleteMutation,
  setArticleToDelete,
}: Pick<
  KnowledgeArticleQueriesState,
  'isLoading' | 'isError' | 'refetch' | 'isPlaceholderData'
> &
  Pick<KnowledgeUrlState, 'viewMode' | 'selectedTags'> &
  Pick<KnowledgeArticleFormState, 'openEditForm'> & {
    hasCachedList: boolean;
    listTopRef: RefObject<HTMLParagraphElement | null>;
    totalArticles: number;
    pagedArticles: Article[];
    toggleTag: (t: string) => void;
    canAuthor: boolean;
    canDelete: boolean;
    deleteMutation: UseMutationResult<void, Error, string>;
    setArticleToDelete: Dispatch<SetStateAction<Article | null>>;
  }) {
  return (
    <>
      {/* DMTE-537: o carregamento fica na área da lista; o cabeçalho (busca,
          ordenação, tags) continua montado para não perder foco nem teclas. */}
      {isLoading && (
        <div className="flex justify-center p-4">
          <EzSpinner label="Carregando artigos..." />
        </div>
      )}
      {isError && !isLoading && hasCachedList && (
        <EzAlert
          variant="warning"
          action={
            <EzButton
              type="button"
              variant="secondary"
              size="small"
              onClick={() => void refetch()}
            >
              Tentar novamente
            </EzButton>
          }
        >
          Não foi possível atualizar os artigos. A lista abaixo pode estar
          desatualizada.
        </EzAlert>
      )}
      <p
        ref={listTopRef}
        aria-live="polite"
        className="text-[14px] text-gray-500"
      >
        {totalArticles > 0
          ? `${totalArticles} ${totalArticles === 1 ? 'artigo' : 'artigos'}`
          : ''}
      </p>
      <div
        data-testid="knowledge-articles"
        data-view-mode={viewMode}
        aria-busy={isPlaceholderData || undefined}
        className={
          viewMode === 'grid'
            ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
            : 'space-y-4'
        }
      >
        {pagedArticles.map((art) => (
          <KnowledgeArticleCard
            key={art.id}
            article={art}
            selectedTags={selectedTags}
            onToggleTag={toggleTag}
            canAuthor={canAuthor}
            canDelete={canDelete}
            onEdit={() => openEditForm(art)}
            onDelete={() => {
              deleteMutation.reset();
              setArticleToDelete(art);
            }}
          />
        ))}
      </div>

      {isError && !isLoading && !hasCachedList && (
        <div className="flex flex-col items-start gap-3">
          <EzAlert variant="error">
            Não foi possível carregar os artigos.
          </EzAlert>
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            onClick={() => void refetch()}
          >
            Tentar novamente
          </EzButton>
        </div>
      )}
    </>
  );
}
