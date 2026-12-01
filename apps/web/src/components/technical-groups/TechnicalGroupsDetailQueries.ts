import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

// As três listas de opções do detalhe do grupo (usuários, clientes e mesas). As consultas
// continuam chamadas pelo detalhe, logo ao montar, na mesma ordem de antes do corte; descer
// cada uma para a sua aba mudaria quando a API é chamada (issue 643).

export interface SimpleUser {
  id: string;
  name: string;
  email: string;
}

export interface SimpleRef {
  id: string;
  name: string;
}

export function useAllUsers() {
  return useQuery({
    queryKey: ['users', 'all'],
    queryFn: async () => {
      const { data: users } = await api.get<SimpleUser[]>('/users');
      return users;
    },
  });
}

export function useAllOrganizations() {
  return useQuery({
    queryKey: ['organizations', 'all'],
    queryFn: async () => {
      const { data: organizations } =
        await api.get<SimpleRef[]>('/organizations');
      return organizations;
    },
  });
}

export function useAllServiceDesks() {
  return useQuery({
    queryKey: ['service-desks', 'all'],
    queryFn: async () => {
      const { data: serviceDesks } =
        await api.get<SimpleRef[]>('/service-desks');
      return serviceDesks;
    },
  });
}
