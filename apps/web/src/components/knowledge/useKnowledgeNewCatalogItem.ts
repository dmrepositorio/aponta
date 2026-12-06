// Cadastro rápido de item de catálogo dentro do formulário de artigo (issue 662: saiu da página
// no mesmo lugar da ordem dos hooks).
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useMutation, type QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ServiceCatalogItem } from './knowledgePageCommon';

export type KnowledgeNewCatalogItemState = ReturnType<
  typeof useKnowledgeNewCatalogItem
>;

export function useKnowledgeNewCatalogItem({
  queryClient,
  setServiceCatalogItemIds,
}: {
  queryClient: QueryClient;
  setServiceCatalogItemIds: Dispatch<SetStateAction<string[]>>;
}) {
  // Formulário simples (nome + descrição) para cadastrar um novo item de
  // catálogo sem sair da página de Conhecimentos, suficiente para popular o
  // multi-select (a tela de administração completa do catálogo não faz
  // parte desta issue).
  const [isNewCatalogItemFormOpen, setIsNewCatalogItemFormOpen] =
    useState(false);
  const [newCatalogItemName, setNewCatalogItemName] = useState('');
  const [newCatalogItemDescription, setNewCatalogItemDescription] =
    useState('');

  const createCatalogItemMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/service-catalog-items', {
        name: newCatalogItemName,
        description: newCatalogItemDescription || undefined,
      });
      return res.data as ServiceCatalogItem;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['service-catalog-items'] });
      setServiceCatalogItemIds((prev) => [...prev, created.id]);
      setNewCatalogItemName('');
      setNewCatalogItemDescription('');
      setIsNewCatalogItemFormOpen(false);
    },
  });

  return {
    isNewCatalogItemFormOpen,
    setIsNewCatalogItemFormOpen,
    newCatalogItemName,
    setNewCatalogItemName,
    newCatalogItemDescription,
    setNewCatalogItemDescription,
    createCatalogItemMutation,
  };
}
