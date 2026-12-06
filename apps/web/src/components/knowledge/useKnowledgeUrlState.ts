// Estado da KnowledgePage que mora na URL e a busca com atraso (issue 662: saiu da página
// sem mudar a ordem dos hooks nem dos efeitos).
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type RefObject,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  SEARCH_DEBOUNCE_MS,
  SORT_VALUES,
  type ArticleSort,
  type ViewMode,
} from './knowledgePageCommon';

export type KnowledgeUrlState = ReturnType<typeof useKnowledgeUrlState>;

export function useKnowledgeUrlState(
  listTopRef: RefObject<HTMLParagraphElement | null>,
) {
  // KNW-03: pasta aberta, busca, tags, ordenação, modo e página moram na URL
  // (?folder, q, tags, sort, view, page): recarregar ou voltar restaura o estado
  // e pasta/busca viram link compartilhável. Valores padrão ficam fora da URL.
  // Sem ?folder = grade de pastas (DMTE-87, Stage 1).
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedFolderId = searchParams.get('folder') || null;
  const search = searchParams.get('q') ?? '';
  const tagsParam = searchParams.get('tags') ?? '';
  const selectedTags = useMemo(
    () => tagsParam.split(',').filter(Boolean),
    [tagsParam],
  );
  const sortParam = searchParams.get('sort');
  const sort: ArticleSort = SORT_VALUES.includes(sortParam as ArticleSort)
    ? (sortParam as ArticleSort)
    : 'updated_desc';
  const viewMode: ViewMode =
    searchParams.get('view') === 'grid' ? 'grid' : 'list';
  const pageParam = Number.parseInt(searchParams.get('page') ?? '', 10);
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? pageParam : 1;

  /** Aplica as mudanças à URL; null/'' remove a chave. `push` abre uma entrada no histórico (pasta). */
  const updateParams = useCallback(
    (patch: Record<string, string | null>, push = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: !push },
      );
    },
    [setSearchParams],
  );

  const CLEAR_VIEW_STATE = {
    q: null,
    tags: null,
    sort: null,
    view: null,
    page: null,
  };
  const openFolder = (id: string) =>
    updateParams({ folder: id, ...CLEAR_VIEW_STATE }, true);
  const closeFolder = () =>
    updateParams({ folder: null, ...CLEAR_VIEW_STATE }, true);

  // KNW-04: o campo é local (digitação sem atraso) e a busca só vai à URL, e
  // portanto à API, 300 ms depois da última tecla.
  const [searchText, setSearchText] = useState(search);
  useEffect(() => {
    setSearchText(search);
  }, [search]);
  useEffect(() => {
    if (searchText === search) return undefined;
    const timer = setTimeout(
      () => updateParams({ q: searchText, page: null }),
      SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const setSort = (value: ArticleSort) =>
    updateParams({ sort: value === 'updated_desc' ? null : value, page: null });
  const setViewMode = (value: ViewMode) =>
    updateParams({ view: value === 'grid' ? 'grid' : null });
  const setPage = (value: number) =>
    updateParams({ page: value > 1 ? String(value) : null });
  // KNW-05: ao trocar de página a lista volta ao topo; sem animação com prefers-reduced-motion.
  const changePage = (value: number) => {
    setPage(value);
    const reduceMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    listTopRef.current?.scrollIntoView?.({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return {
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
  };
}
