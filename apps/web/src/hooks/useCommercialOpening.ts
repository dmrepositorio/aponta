import { useIsFetching } from '@tanstack/react-query';
import { useEffectivePermissions } from './usePermissions';
import { useFeatureFlag } from './useFeatureFlag';

export type CommercialOpening = 'checking' | 'filter' | 'assign';

export function useCommercialOpening(role?: string): CommercialOpening {
  const enabled = useFeatureFlag('ticket-commercial-organization-on-create');
  const loadingFlags = useIsFetching({ queryKey: ['feature-flags'] });
  const access = useEffectivePermissions();
  if (role !== 'ADMIN' && role !== 'AGENT' && role !== 'AGENT_MASTER')
    return 'filter';
  if (!enabled) return loadingFlags ? 'checking' : 'filter';
  if (access.isPending) return 'checking';
  const permissions = access.data;
  if (!permissions || access.isError) return 'filter';
  if (
    !permissions.isRbacPermissionOnly &&
    role === 'ADMIN' &&
    permissions.isAdmin
  )
    return 'assign';
  if (!permissions.permissions.includes('MANAGE_BILLING')) return 'filter';
  // O modo exclusivo também exige escopo de mesa interna, mesmo para ADMIN.
  if (
    permissions.isRbacPermissionOnly &&
    !permissions.permissions.some(
      (key) =>
        key === 'VIEW_ALL_SERVICE_DESKS' ||
        key === 'VIEW_ASSIGNED_SERVICE_DESKS',
    )
  )
    return 'filter';
  return 'assign';
}
