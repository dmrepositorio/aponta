// Estado e mutações do formulário de artigo da KnowledgePage (issue 662: saíram da página na
// mesma ordem dos hooks e dos efeitos).
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useMutation, type QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import {
  NOTICE_MS,
  type Article,
  type ArticleVisibility,
} from './knowledgePageCommon';
import { useKnowledgeNewCatalogItem } from './useKnowledgeNewCatalogItem';

export type KnowledgeArticleFormState = ReturnType<
  typeof useKnowledgeArticleForm
>;

export function useKnowledgeArticleForm({
  queryClient,
  selectedFolderId,
  titleRef,
  formRef,
}: {
  queryClient: QueryClient;
  selectedFolderId: string | null;
  titleRef: RefObject<HTMLInputElement | null>;
  formRef: RefObject<HTMLFormElement | null>;
}) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<ArticleVisibility>('PUBLIC');
  const [formTags, setFormTags] = useState<string[]>([]);
  const [agentGroupIds, setAgentGroupIds] = useState<string[]>([]);
  const [organizationIds, setOrganizationIds] = useState<string[]>([]);
  const [autoShareWithNewOrganizations, setAutoShareWithNewOrganizations] =
    useState(false);
  const [serviceCatalogItemIds, setServiceCatalogItemIds] = useState<string[]>(
    [],
  );
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const newCatalogItem = useKnowledgeNewCatalogItem({
    queryClient,
    setServiceCatalogItemIds,
  });

  // Título e conteúdo de quando o formulário abriu: base do "Cancelar" com confirmação.
  const initialForm = useRef({ title: '', content: '' });
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useKnowledgeSavedNotice();

  const openNewForm = () => {
    initialForm.current = { title: '', content: '' };
    saveMutation.reset();
    setEditingId(null);
    setTitle('');
    setContent('');
    setVisibility('PUBLIC');
    setFormTags([]);
    setAgentGroupIds([]);
    setOrganizationIds([]);
    setAutoShareWithNewOrganizations(false);
    setServiceCatalogItemIds([]);
    setIsFormOpen(true);
  };

  const openEditForm = (art: Article) => {
    initialForm.current = { title: art.title, content: art.content };
    saveMutation.reset();
    setEditingId(art.id);
    setTitle(art.title);
    setContent(art.content);
    setVisibility(art.visibility);
    setFormTags(art.tags ?? []);
    setAgentGroupIds((art.allowedAgentGroups ?? []).map((g) => g.id));
    setOrganizationIds((art.allowedOrganizations ?? []).map((o) => o.id));
    setAutoShareWithNewOrganizations(
      art.autoShareWithNewOrganizations ?? false,
    );
    setServiceCatalogItemIds((art.serviceCatalogItems ?? []).map((c) => c.id));
    setIsFormOpen(true);
  };

  useKnowledgeArticleFormFocus(isFormOpen, editingId, titleRef, formRef);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: {
        title: string;
        content: string;
        visibility: ArticleVisibility;
        tags: string[];
        folderId?: string;
        agentGroupIds: string[];
        organizationIds: string[];
        autoShareWithNewOrganizations: boolean;
        serviceCatalogItemIds: string[];
      } = {
        title,
        content,
        visibility,
        tags: formTags,
        // KNW-06: só Privado compartilha; Público não carrega listas antigas.
        agentGroupIds: visibility === 'PRIVATE' ? agentGroupIds : [],
        organizationIds: visibility === 'PRIVATE' ? organizationIds : [],
        autoShareWithNewOrganizations:
          visibility === 'PRIVATE' ? autoShareWithNewOrganizations : false,
        serviceCatalogItemIds,
      };

      // Um artigo criado dentro de uma pasta já nasce associado a ela.
      if (!editingId && selectedFolderId) {
        payload.folderId = selectedFolderId;
      }

      if (editingId) {
        return api.patch(`/articles/${editingId}`, payload).then((r) => r.data);
      }
      return api.post('/articles', payload).then((r) => r.data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] });
      setSavedNotice(editingId ? 'Artigo atualizado.' : 'Artigo salvo.');
      setIsFormOpen(false);
    },
  });

  const isFormDirty =
    title !== initialForm.current.title ||
    content !== initialForm.current.content;
  const cancelForm = () => {
    if (isFormDirty) {
      setIsDiscardOpen(true);
      return;
    }
    setIsFormOpen(false);
  };

  return {
    isFormOpen,
    setIsFormOpen,
    editingId,
    title,
    setTitle,
    content,
    setContent,
    visibility,
    setVisibility,
    formTags,
    setFormTags,
    agentGroupIds,
    setAgentGroupIds,
    organizationIds,
    setOrganizationIds,
    autoShareWithNewOrganizations,
    setAutoShareWithNewOrganizations,
    serviceCatalogItemIds,
    setServiceCatalogItemIds,
    isShareModalOpen,
    setIsShareModalOpen,
    newCatalogItem,
    isDiscardOpen,
    setIsDiscardOpen,
    savedNotice,
    setSavedNotice,
    openNewForm,
    openEditForm,
    saveMutation,
    cancelForm,
  };
}

function useKnowledgeSavedNotice() {
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!savedNotice) return undefined;
    const timer = setTimeout(() => setSavedNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [savedNotice]);
  return [savedNotice, setSavedNotice] as const;
}

function useKnowledgeArticleFormFocus(
  isFormOpen: boolean,
  editingId: string | null,
  titleRef: RefObject<HTMLInputElement | null>,
  formRef: RefObject<HTMLFormElement | null>,
) {
  // O formulário abre inline e empurra a lista: o foco vai ao título. Ao editar,
  // o formulário entra na vista (KNW-11): sem animação com prefers-reduced-motion.
  useEffect(() => {
    if (!isFormOpen) return;
    titleRef.current?.focus({ preventScroll: editingId !== null });
    if (editingId !== null) {
      const reduceMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
        false;
      formRef.current?.scrollIntoView?.({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }, [isFormOpen, editingId]);
}
