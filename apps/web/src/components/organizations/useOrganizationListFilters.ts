import { useMemo, useState } from 'react';
import { applyDynamicFilters } from '../ds/EzDynamicFilter';
import type { EzDynamicFilterRule } from '../ds/EzDynamicFilter';
import { ORG_FILTER_FIELDS } from './organizationFilterFields';
import type { Organization } from './organizationsPageTypes';

/** Filtros do modo lista. Fica na página, e não na gaveta, para os filtros sobreviverem à ida ao formulário. */
export function useOrganizationListFilters(orgs: Organization[] | undefined) {
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [activeSavedFilterId, setActiveSavedFilterId] = useState<string | null>(
    null,
  );
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'ALL' | 'ACTIVE' | 'INACTIVE'
  >('ALL');
  const [filterDocType, setFilterDocType] = useState<'ALL' | 'CNPJ' | 'CPF'>(
    'ALL',
  );
  const [dynamicRules, setDynamicRules] = useState<EzDynamicFilterRule[]>([]);

  const filteredOrgs = useMemo(() => {
    const base = (orgs ?? []).filter((org) => {
      if (filterStatus === 'ACTIVE' && org.active === false) return false;
      if (filterStatus === 'INACTIVE' && org.active !== false) return false;
      if (filterDocType === 'CNPJ' && org.documentType === 'CPF') return false;
      if (filterDocType === 'CPF' && org.documentType !== 'CPF') return false;
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase().trim();
        const matchesName = org.name.toLowerCase().includes(query);
        const matchesLegal = org.legalName?.toLowerCase().includes(query);
        const matchesCnpj = org.cnpj?.includes(query);
        const matchesCpf = org.cpf?.includes(query);
        if (!matchesName && !matchesLegal && !matchesCnpj && !matchesCpf)
          return false;
      }
      return true;
    });
    return applyDynamicFilters(base, dynamicRules, ORG_FILTER_FIELDS);
  }, [orgs, filterStatus, filterDocType, filterSearch, dynamicRules]);

  const filtersHideAllOrgs =
    !!orgs && orgs.length > 0 && filteredOrgs.length === 0;

  const clearFilters = () => {
    setFilterSearch('');
    setFilterStatus('ALL');
    setFilterDocType('ALL');
    setDynamicRules([]);
    setActiveSavedFilterId(null);
  };

  return {
    isFilterPanelOpen,
    setIsFilterPanelOpen,
    activeSavedFilterId,
    setActiveSavedFilterId,
    filterSearch,
    setFilterSearch,
    filterStatus,
    setFilterStatus,
    filterDocType,
    setFilterDocType,
    dynamicRules,
    setDynamicRules,
    filteredOrgs,
    filtersHideAllOrgs,
    clearFilters,
  };
}
