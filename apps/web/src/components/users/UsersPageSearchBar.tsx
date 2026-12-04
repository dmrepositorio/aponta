import { RefObject } from 'react';
import { EzTextInput } from '../ds';
import type { Filters } from './usersPageCommon';
import { UserListItem } from '../../hooks/useUsers';

// Campo de busca da lista de usuários e o aviso de filtro por campo. O `searchRef` vem da página,
// porque o atalho "/" que foca a busca é um efeito da página
// (issue 653, divisão da UsersPage sem mudar comportamento).

interface UsersPageSearchBarProps {
  searchRef: RefObject<HTMLInputElement | null>;
  filters: Filters;
  change: (patch: Partial<Filters>) => void;
  hasDynamicRules: boolean;
  users: UserListItem[];
  loadedCount: number;
}

export function UsersPageSearchBar({
  searchRef,
  filters,
  change,
  hasDynamicRules,
  users,
  loadedCount,
}: UsersPageSearchBarProps) {
  return (
    <div className="border-b border-gray-200 px-3 py-2">
      <EzTextInput
        ref={searchRef}
        id="users-search-input"
        aria-label="Buscar usuário"
        placeholder="Buscar por nome ou e-mail… (/)"
        autoComplete="off"
        value={filters.search}
        onChange={(e) => change({ search: e.target.value })}
      />
      {hasDynamicRules && (
        <p className="mt-1.5 text-xs text-gray-700">
          Filtro por campo aplicado só a esta página ({users.length} de{' '}
          {loadedCount} usuários carregados).
        </p>
      )}
    </div>
  );
}
