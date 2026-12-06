// Organizações e itens de catálogo para o formulário de artigo (issue 662: saíram da página
// na mesma ordem).
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type {
  OrganizationWithAgentGroups,
  ServiceCatalogItem,
} from './knowledgePageCommon';

export type KnowledgeSharingSources = ReturnType<
  typeof useKnowledgeSharingSources
>;

export function useKnowledgeSharingSources({
  canAuthor,
  selectedFolderId,
}: {
  canAuthor: boolean;
  selectedFolderId: string | null;
}) {
  // Fontes para o diálogo de compartilhamento e para o multi-select de
  // Catálogo de Serviços — só necessárias para quem pode autorar artigos.
  const { data: organizations } = useQuery<OrganizationWithAgentGroups[]>({
    queryKey: ['organizations-for-knowledge-sharing'],
    queryFn: async () => {
      const res = await api.get('/organizations');
      return res.data;
    },
    enabled: canAuthor && selectedFolderId !== null,
  });

  const { data: catalogItems } = useQuery<ServiceCatalogItem[]>({
    queryKey: ['service-catalog-items'],
    queryFn: async () => {
      const res = await api.get('/service-catalog-items');
      return res.data;
    },
    enabled: canAuthor && selectedFolderId !== null,
  });

  const agentGroupOptions = useMemo(
    () =>
      (organizations ?? []).flatMap((org) =>
        (org.agentGroups ?? []).map((group) => ({
          value: group.id,
          label: `${org.name} / ${group.name}`,
        })),
      ),
    [organizations],
  );

  const organizationOptions = useMemo(
    () =>
      (organizations ?? []).map((org) => ({ value: org.id, label: org.name })),
    [organizations],
  );

  const catalogItemOptions = useMemo(
    () =>
      (catalogItems ?? []).map((item) => ({
        value: item.id,
        label: item.name,
      })),
    [catalogItems],
  );

  return { agentGroupOptions, organizationOptions, catalogItemOptions };
}
