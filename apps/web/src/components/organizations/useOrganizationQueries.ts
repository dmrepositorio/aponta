import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type {
  Organization,
  OrganizationDetail,
  OrganizationUser,
  ServiceDeskRef,
} from './organizationsPageTypes';

interface UseOrganizationQueriesOptions {
  isAdmin: boolean;
  mode: 'list' | 'form';
  detailOrgId: string | null;
}

export function useOrganizationQueries({
  isAdmin,
  mode,
  detailOrgId,
}: UseOrganizationQueriesOptions) {
  const {
    data: orgs,
    isLoading: isLoadingOrgs,
    isError: isErrorOrgs,
    refetch: refetchOrgs,
  } = useQuery({
    queryKey: ['organizations'],
    queryFn: async () => {
      const { data } = await api.get<Organization[]>('/organizations');
      return data;
    },
    enabled: isAdmin,
  });

  const { data: usersList, isLoading: isLoadingUsers } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const { data } = await api.get<OrganizationUser[]>('/users');
      return data;
    },
    enabled: isAdmin,
  });

  const { data: serviceDesks } = useQuery({
    queryKey: ['service-desks', 'all-for-org-link'],
    queryFn: async () => {
      const { data } = await api.get<ServiceDeskRef[]>('/service-desks');
      return data;
    },
    enabled: isAdmin && mode === 'form' && !!detailOrgId,
  });

  const { data: orgDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['organizations', detailOrgId],
    queryFn: async () => {
      const { data } = await api.get<OrganizationDetail>(
        `/organizations/${detailOrgId}`,
      );
      return data;
    },
    enabled: isAdmin && !!detailOrgId,
  });

  return {
    orgs,
    isLoadingOrgs,
    isErrorOrgs,
    refetchOrgs,
    usersList,
    isLoadingUsers,
    serviceDesks,
    orgDetail,
    isLoadingDetail,
  };
}
