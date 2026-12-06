// Cabeçalho da pasta aberta: breadcrumb, busca e "+ Novo artigo" (issue 662).
import type { RefObject } from 'react';
import { EzBreadcrumb, EzButton, EzPageHeader, EzTextInput } from '../ds';
import type { KnowledgeArticleQueriesState } from './useKnowledgeArticleQueries';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';
import type { KnowledgeUrlState } from './useKnowledgeUrlState';

export function KnowledgePageHeader({
  closeFolder,
  selectedFolder,
  searchRef,
  searchText,
  setSearchText,
  canAuthor,
  openNewForm,
  isFormOpen,
}: Pick<KnowledgeUrlState, 'closeFolder' | 'searchText' | 'setSearchText'> &
  Pick<KnowledgeArticleQueriesState, 'selectedFolder'> &
  Pick<KnowledgeArticleFormState, 'openNewForm' | 'isFormOpen'> & {
    searchRef: RefObject<HTMLInputElement | null>;
    canAuthor: boolean;
  }) {
  return (
    <EzPageHeader
      title="Base de Conhecimento (FAQ)"
      breadcrumbs={
        <EzBreadcrumb
          items={[
            { label: 'Pastas', onClick: closeFolder },
            { label: selectedFolder?.name ?? '...' },
          ]}
        />
      }
      actions={
        <>
          <EzTextInput
            ref={searchRef}
            type="search"
            placeholder="Buscar palavra-chave..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            title="busca por palavra-chave"
            className="w-40 sm:w-[280px]"
          />
          {canAuthor && (
            <EzButton
              type="button"
              onClick={openNewForm}
              disabled={isFormOpen}
              title={
                isFormOpen
                  ? 'O formulário de artigo já está aberto.'
                  : undefined
              }
              className="shrink-0"
            >
              + Novo artigo
            </EzButton>
          )}
        </>
      }
    />
  );
}
