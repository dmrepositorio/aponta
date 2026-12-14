import { useMemo, useRef, useState } from 'react';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import {
  useEffectivePermissions,
  useHasPermission,
} from '../hooks/usePermissions';
import { api } from '../lib/api';
import { EzPageLayout, EzPagination } from '../components/ds';
import { KnowledgeFoldersGrid } from '../components/knowledge/KnowledgeFoldersGrid';
import { KnowledgePageArticleForm } from '../components/knowledge/KnowledgePageArticleForm';
import { KnowledgePageArticleList } from '../components/knowledge/KnowledgePageArticleList';
import { KnowledgePageDialogs } from '../components/knowledge/KnowledgePageDialogs';
import { KnowledgePageEmptyState } from '../components/knowledge/KnowledgePageEmptyState';
import { KnowledgePageHeader } from '../components/knowledge/KnowledgePageHeader';
import { KnowledgePageListToolbar } from '../components/knowledge/KnowledgePageListToolbar';
import { KnowledgePageShareModal } from '../components/knowledge/KnowledgePageShareModal';
import {
  KnowledgePageActiveTags,
  KnowledgePageTagCloud,
} from '../components/knowledge/KnowledgePageTagFilters';
import {
  PAGE_SIZE,
  type Article,
} from '../components/knowledge/knowledgePageCommon';
import { useKnowledgeArticleForm } from '../components/knowledge/useKnowledgeArticleForm';
import { useKnowledgeArticleQueries } from '../components/knowledge/useKnowledgeArticleQueries';
import { useKnowledgeSharingSources } from '../components/knowledge/useKnowledgeSharingSources';
import { useKnowledgeUrlState } from '../components/knowledge/useKnowledgeUrlState';

// #556 Lote 4c: com a flag ligada, MANAGE_KNOWLEDGE_BASE libera autoria;
// com a flag desligada, AGENT/AGENT_MASTER/ADMIN podem criar/editar (retrocompatibilidade).
function useKnowledgeCanAuthor(): boolean {
  const user = useAuthStore((state) => state.user);
  const { data: perms } = useEffectivePermissions();
  if (perms?.isRbacPermissionOnly)
    return perms.permissions.includes('MANAGE_KNOWLEDGE_BASE');
  return (
    user?.role === 'AGENT' ||
    user?.role === 'AGENT_MASTER' ||
    user?.role === 'ADMIN'
  );
}

// Issue 662: a página monta as partes. O estado saiu em hooks chamados na mesma ordem de antes
// (URL e busca, consultas, fontes do compartilhamento, formulário), para os efeitos e as
// consultas rodarem na mesma sequência; as partes visuais só recebem props.
export function KnowledgePage() {
  const user = useAuthStore((state) => state.user);
  const canAuthor = useKnowledgeCanAuthor();
  const canDelete = useHasPermission('MANAGE_KNOWLEDGE_BASE');

  const queryClient = useQueryClient();
  const searchRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const listTopRef = useRef<HTMLParagraphElement>(null);
  const {
    selectedFolderId,
    search,
    selectedTags,
    sort,
    viewMode,
    page,
    updateParams,
    CLEAR_VIEW_STATE,
    openFolder,
    closeFolder,
    searchText,
    setSearchText,
    setSort,
    setViewMode,
    changePage,
  } = useKnowledgeUrlState(listTopRef);
  const [articleToDelete, setArticleToDelete] = useState<Article | null>(null);

  const {
    selectedFolder,
    articles,
    isLoading,
    isError,
    isPlaceholderData,
    refetch,
    knownTags,
  } = useKnowledgeArticleQueries({
    selectedFolderId,
    search,
    selectedTags,
    sort,
    updateParams,
    CLEAR_VIEW_STATE,
  });
  const { agentGroupOptions, organizationOptions, catalogItemOptions } =
    useKnowledgeSharingSources({ canAuthor, selectedFolderId });

  const hasCachedList = !!articles?.length;
  const totalArticles = articles?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalArticles / PAGE_SIZE));
  // Uma página além do fim (link antigo, artigo excluído) mostra a última.
  const currentPage = Math.min(page, totalPages);
  const pagedArticles = useMemo(
    () =>
      (articles ?? []).slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE,
      ),
    [articles, currentPage],
  );

  const hasFilters = search !== '' || selectedTags.length > 0;
  const clearFilters = () => {
    setSearchText('');
    updateParams({ q: null, tags: null, page: null });
    searchRef.current?.focus();
  };

  // Tiflux-parity: filtro por múltiplas tags reinicia a paginação.
  const toggleTag = (t: string) => {
    const next = selectedTags.includes(t)
      ? selectedTags.filter((x) => x !== t)
      : [...selectedTags, t];
    updateParams({ tags: next.join(','), page: null });
  };

  const form = useKnowledgeArticleForm({
    queryClient,
    selectedFolderId,
    titleRef,
    formRef,
  });
  const { isFormOpen, openNewForm, openEditForm } = form;

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/articles/${id}`);
    },
  });

  if (selectedFolderId === null) {
    // A grade de pastas monta o próprio EzPageLayout/EzPageHeader.
    return (
      <KnowledgeFoldersGrid onOpenFolder={openFolder} canAuthor={canAuthor} />
    );
  }

  return (
    <EzPageLayout
      header={
        <KnowledgePageHeader
          closeFolder={closeFolder}
          selectedFolder={selectedFolder}
          searchRef={searchRef}
          searchText={searchText}
          setSearchText={setSearchText}
          canAuthor={canAuthor}
          openNewForm={openNewForm}
          isFormOpen={isFormOpen}
        />
      }
    >
      {!user && (
        <p className="mb-4 text-sm text-gray-500">
          Exibindo apenas artigos públicos
        </p>
      )}

      {knownTags.length > 0 && (
        <KnowledgePageTagCloud
          knownTags={knownTags}
          selectedTags={selectedTags}
          toggleTag={toggleTag}
        />
      )}

      {selectedTags.length > 0 && (
        <KnowledgePageActiveTags
          selectedTags={selectedTags}
          toggleTag={toggleTag}
        />
      )}

      {canAuthor && isFormOpen && (
        <KnowledgePageArticleForm
          {...form}
          formRef={formRef}
          titleRef={titleRef}
          knownTags={knownTags}
          articles={articles}
          catalogItemOptions={catalogItemOptions}
        />
      )}

      <KnowledgePageShareModal
        {...form}
        agentGroupOptions={agentGroupOptions}
        organizationOptions={organizationOptions}
      />

      <KnowledgePageListToolbar
        sort={sort}
        setSort={setSort}
        viewMode={viewMode}
        setViewMode={setViewMode}
      />

      <KnowledgePageArticleList
        isLoading={isLoading}
        isError={isError}
        hasCachedList={hasCachedList}
        refetch={refetch}
        listTopRef={listTopRef}
        totalArticles={totalArticles}
        viewMode={viewMode}
        isPlaceholderData={isPlaceholderData}
        pagedArticles={pagedArticles}
        selectedTags={selectedTags}
        toggleTag={toggleTag}
        canAuthor={canAuthor}
        canDelete={canDelete}
        openEditForm={openEditForm}
        deleteMutation={deleteMutation}
        setArticleToDelete={setArticleToDelete}
      />
      {!isLoading && !isError && !articles?.length && (
        <KnowledgePageEmptyState
          hasFilters={hasFilters}
          clearFilters={clearFilters}
          canAuthor={canAuthor}
          isFormOpen={isFormOpen}
          openNewForm={openNewForm}
        />
      )}

      <KnowledgePageDialogs
        {...form}
        articleToDelete={articleToDelete}
        setArticleToDelete={setArticleToDelete}
        deleteMutation={deleteMutation}
        queryClient={queryClient}
      />

      <EzPagination
        currentPage={currentPage}
        totalPages={totalPages}
        onChange={changePage}
        className="mt-6 justify-center"
      />
    </EzPageLayout>
  );
}

export default KnowledgePage;
