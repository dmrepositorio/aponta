import { Dispatch, SetStateAction } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import {
  EzButton,
  EzEmptyCard,
  EzEntityGrid,
  EzPagination,
  EzSpinner,
} from '../ds';
import { Filters, NO_FILTERS } from './usersPageCommon';
import { UserListItem, UsersListMeta } from '../../hooks/useUsers';
import type { UserScreenConfig } from '../../hooks/useUserScreenConfig';

// Área da grade de usuários: carregando, erro, vazio, a grade e a paginação. A consulta, a seleção e a
// chave da grade ficam na página, porque a barra em lote e o diálogo de confirmação dependem delas
// (issue 653, divisão da UsersPage sem mudar comportamento).

interface UsersPageGridContentProps {
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
  users: UserListItem[];
  hasActiveFilters: boolean;
  change: (patch: Partial<Filters>) => void;
  canCreate: boolean;
  guard: (action: () => void) => void;
  startNew: () => void;
  gridKey: string;
  columns: ColumnDef<UserListItem>[];
  config: UserScreenConfig;
  setSelection: Dispatch<SetStateAction<{ key: string; rows: UserListItem[] }>>;
  meta: UsersListMeta | undefined;
  page: number;
  setPage: Dispatch<SetStateAction<number>>;
}

export function UsersPageGridContent({
  isLoading,
  isError,
  refetch,
  users,
  hasActiveFilters,
  change,
  canCreate,
  guard,
  startNew,
  gridKey,
  columns,
  config,
  setSelection,
  meta,
  page,
  setPage,
}: UsersPageGridContentProps) {
  return (
    <div
      data-testid="users-grid-content"
      className="isolate flex min-w-0 flex-1 touch-pan-x touch-pan-y flex-col overflow-x-auto overscroll-x-contain p-3"
    >
      {isLoading ? (
        <div className="p-8">
          <EzSpinner label="Carregando usuários…" />
        </div>
      ) : isError ? (
        <div className="p-4">
          <EzEmptyCard
            title="Erro ao carregar usuários."
            action={
              <EzButton
                variant="secondary"
                size="small"
                label="Tentar de novo"
                onClick={() => void refetch()}
              />
            }
          />
        </div>
      ) : users.length === 0 ? (
        <div className="p-4">
          {hasActiveFilters ? (
            <EzEmptyCard
              title="Nenhum usuário encontrado com estes filtros"
              action={
                <EzButton
                  variant="secondary"
                  size="small"
                  label="Limpar filtros"
                  onClick={() => change(NO_FILTERS)}
                />
              }
            />
          ) : (
            <EzEmptyCard
              title="Nenhum usuário encontrado."
              action={
                canCreate ? (
                  <EzButton
                    variant="secondary"
                    size="small"
                    label="Novo usuário"
                    onClick={() => guard(startNew)}
                  />
                ) : undefined
              }
            />
          )}
        </div>
      ) : (
        <EzEntityGrid
          tableLabel="Usuários"
          key={gridKey}
          data={users}
          columns={columns}
          selectable
          showRowNumbers
          compactBelowSm
          enableColumnGrouping={false}
          enableColumnMenu
          enableColumnFilters
          zebraStriping
          showStatusBar={false}
          density={config.grid.density}
          initialColumnVisibility={config.grid.columnVisibility}
          onSelectionChange={(rows) => setSelection({ key: gridKey, rows })}
        />
      )}
      {meta && meta.totalPages > 1 && (
        <div className="px-1 pt-3">
          <EzPagination
            currentPage={page}
            totalPages={meta.totalPages}
            totalItems={meta.total}
            pageSize={meta.pageSize}
            onChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
