// Consultas de pastas e artigos da KnowledgePage (issue 662: saíram da página na mesma ordem).
import { useEffect, useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { KnowledgeFolder } from './KnowledgeFoldersGrid';
import type { Article, ArticleSort } from './knowledgePageCommon';
import type { KnowledgeUrlState } from './useKnowledgeUrlState';

export type KnowledgeArticleQueriesState = ReturnType<
  typeof useKnowledgeArticleQueries
>;

export function useKnowledgeArticleQueries({
  selectedFolderId,
  search,
  selectedTags,
  sort,
  updateParams,
  CLEAR_VIEW_STATE,
}: Pick<
  KnowledgeUrlState,
  | 'selectedFolderId'
  | 'search'
  | 'selectedTags'
  | 'sort'
  | 'updateParams'
  | 'CLEAR_VIEW_STATE'
>) {
  // Reutiliza a mesma queryKey da KnowledgeFoldersGrid para ler o nome da
  // pasta selecionada (breadcrumb) a partir do cache já populado por ela,
  // sem disparar uma segunda requisição.
  const { data: folders, isFetching: foldersFetching } = useQuery<
    KnowledgeFolder[]
  >({
    queryKey: ['knowledge-folders'],
    queryFn: async () => {
      const res = await api.get('/knowledge-folders');
      return res.data;
    },
    enabled: selectedFolderId !== null,
  });
  const selectedFolder = folders?.find((f) => f.id === selectedFolderId);

  // Pasta inexistente ou sem acesso na URL: cai na grade (a lista de pastas já
  // vem filtrada pelo que o usuário pode ver).
  useEffect(() => {
    if (selectedFolderId && folders && !foldersFetching && !selectedFolder) {
      updateParams({ folder: null, ...CLEAR_VIEW_STATE });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFolderId, folders, foldersFetching, selectedFolder]);

  const fetchArticles = async (filters: {
    search: string;
    tags: string[];
    sort: ArticleSort;
  }) => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
    if (filters.sort !== 'updated_desc') params.set('sort', filters.sort);
    if (selectedFolderId) params.set('folderId', selectedFolderId);

    // Even if user not logged in, api.get works for public articles.
    const res = await api.get(`/articles?${params.toString()}`);
    return res.data as Article[];
  };

  const {
    data: articles,
    isLoading,
    isError,
    isPlaceholderData,
    refetch,
  } = useQuery<Article[]>({
    queryKey: [
      'articles',
      { search, tags: selectedTags, sort, folderId: selectedFolderId },
    ],
    queryFn: () => fetchArticles({ search, tags: selectedTags, sort }),
    enabled: selectedFolderId !== null,
    // KNW-04: a lista anterior fica na tela enquanto a nova carrega, mas só a da
    // mesma pasta (outra pasta mostraria artigos que não são dela).
    placeholderData: (previous, previousQuery) => {
      const previousFolder = (
        previousQuery?.queryKey[1] as { folderId?: string | null } | undefined
      )?.folderId;
      return previousFolder === selectedFolderId
        ? keepPreviousData(previous)
        : undefined;
    },
  });

  // KNW-07: as tags já usadas na pasta alimentam as sugestões do formulário e a
  // lista de filtro. Vêm da lista sem filtro (mesma chave da lista principal
  // quando não há filtro, então sem requisição extra) para que filtrar não
  // esconda as demais tags; não há endpoint de tags.
  const { data: folderArticles } = useQuery<Article[]>({
    queryKey: [
      'articles',
      {
        search: '',
        tags: [],
        sort: 'updated_desc',
        folderId: selectedFolderId,
      },
    ],
    queryFn: () =>
      fetchArticles({ search: '', tags: [], sort: 'updated_desc' }),
    enabled: selectedFolderId !== null,
  });
  const knownTags = useMemo(() => {
    const unique = new Set<string>();
    for (const art of folderArticles ?? [])
      for (const tag of art.tags ?? []) unique.add(tag);
    for (const tag of selectedTags) unique.add(tag);
    return [...unique].sort((a, b) =>
      a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }),
    );
  }, [folderArticles, selectedTags]);

  return {
    selectedFolder,
    articles,
    isLoading,
    isError,
    isPlaceholderData,
    refetch,
    knownTags,
  };
}
