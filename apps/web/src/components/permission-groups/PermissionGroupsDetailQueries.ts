import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

// Consultas do detalhe do grupo de permissões: a busca de usuários da aba Vínculos e a lista de
// grupos de atendentes. São chamadas ao montar o detalhe, como antes, e não ao abrir a aba
// (issue 651, divisão da PermissionGroupsPage sem mudar comportamento).

export interface SimpleUser {
  id: string;
  name: string;
  email: string;
}

export interface SimpleRef {
  id: string;
  name: string;
}

export const USER_SEARCH_DEBOUNCE_MS = 300;
const USER_SEARCH_PAGE_SIZE = 20;

// Primeira página de /users filtrada por `q` (nome ou e-mail). A chave é própria: ['users','all'] segue
// sendo a lista completa de outra tela.
export function useUserSearch(term: string) {
  return useQuery({
    queryKey: ['users', 'search', term],
    queryFn: async () => {
      const { data } = await api.get<{ data: SimpleUser[] }>('/users', {
        params: {
          ...(term ? { q: term } : {}),
          page: 1,
          pageSize: USER_SEARCH_PAGE_SIZE,
        },
      });
      return data.data;
    },
    placeholderData: keepPreviousData,
  });
}

export function useAllTechnicalGroups() {
  return useQuery({
    queryKey: ['technical-groups'],
    queryFn: async () => {
      const { data } = await api.get<SimpleRef[]>('/technical-groups');
      return data;
    },
  });
}
