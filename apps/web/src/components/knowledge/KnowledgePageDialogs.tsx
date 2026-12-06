// Diálogos de excluir e de descartar, e o aviso de artigo salvo (issue 662).
import type { Dispatch, SetStateAction } from 'react';
import type { QueryClient, UseMutationResult } from '@tanstack/react-query';
import { EzAlert, EzDialog, EzToast } from '../ds';
import { knowledgeApiError } from './knowledgeApiError';
import type { Article } from './knowledgePageCommon';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';

export function KnowledgePageDialogs({
  articleToDelete,
  setArticleToDelete,
  deleteMutation,
  queryClient,
  isDiscardOpen,
  setIsDiscardOpen,
  setIsFormOpen,
  savedNotice,
  setSavedNotice,
}: Pick<
  KnowledgeArticleFormState,
  | 'isDiscardOpen'
  | 'setIsDiscardOpen'
  | 'setIsFormOpen'
  | 'savedNotice'
  | 'setSavedNotice'
> & {
  articleToDelete: Article | null;
  setArticleToDelete: Dispatch<SetStateAction<Article | null>>;
  deleteMutation: UseMutationResult<void, Error, string>;
  queryClient: QueryClient;
}) {
  return (
    <>
      <EzDialog
        open={articleToDelete !== null}
        variant="danger"
        title="Excluir artigo"
        message={`Excluir o artigo "${articleToDelete?.title ?? ''}"?`}
        confirmLoading={deleteMutation.isPending}
        onCancel={() => {
          setArticleToDelete(null);
          deleteMutation.reset();
        }}
        onConfirm={() => {
          if (!articleToDelete || deleteMutation.isPending) return;
          // KNW-01: o diálogo fecha só no sucesso; a recusa da API aparece nele.
          deleteMutation.mutate(articleToDelete.id, {
            onSuccess: () => {
              queryClient.invalidateQueries({ queryKey: ['articles'] });
              setArticleToDelete(null);
            },
          });
        }}
      >
        {deleteMutation.isError && (
          <EzAlert variant="error" className="mt-3">
            {knowledgeApiError(
              deleteMutation.error,
              'Não foi possível excluir o artigo.',
            )}
          </EzAlert>
        )}
      </EzDialog>

      <EzDialog
        open={isDiscardOpen}
        variant="warning"
        title="Descartar alterações?"
        message="O título e o conteúdo alterados serão perdidos."
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        onCancel={() => setIsDiscardOpen(false)}
        onConfirm={() => {
          setIsDiscardOpen(false);
          setIsFormOpen(false);
        }}
      />

      {savedNotice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <div>
            <EzToast
              variant="success"
              title={savedNotice}
              onClose={() => setSavedNotice(null)}
            />
          </div>
        </div>
      )}
    </>
  );
}
