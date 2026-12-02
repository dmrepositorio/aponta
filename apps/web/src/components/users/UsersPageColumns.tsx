import { ColumnDef } from '@tanstack/react-table';
import { ActiveTag } from '../ActiveTag';
import { EzTag } from '../ds';
import { ROLE_LABELS } from './UserForm';
import { UserListItem } from '../../hooks/useUsers';

// Colunas da grade de usuários. Recebem `onOpen` porque abrir um usuário passa pela guarda de
// alterações não salvas, que fica na página
// (issue 653, divisão da UsersPage sem mudar comportamento).

const statusOf = (u: UserListItem) =>
  !u.active ? 'Inativo' : u.pending ? 'Convite pendente' : 'Ativo';

export function userColumns(
  onOpen: (id: string) => void,
): ColumnDef<UserListItem>[] {
  return [
    {
      id: 'name',
      header: 'Nome',
      size: 240,
      meta: { truncate: true },
      accessorFn: (u) => u.name,
      cell: ({ row }) => (
        <div className="min-w-0">
          <button
            type="button"
            title={row.original.name}
            onClick={() => onOpen(row.original.id)}
            className="block max-w-full truncate text-left font-medium text-brand-700 hover:underline cursor-pointer"
          >
            {row.original.name}
          </button>
          <div
            className="truncate text-xs text-gray-500"
            title={row.original.email}
          >
            {row.original.email}
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      size: 144,
      accessorFn: statusOf,
      cell: ({ row }) => (
        <ActiveTag
          active={row.original.active}
          pending={row.original.pending}
        />
      ),
    },
    {
      id: 'permissionGroups',
      header: 'Grupos de permissões',
      size: 220,
      meta: { hideBelowSm: true },
      accessorFn: (u) => u.permissionGroups.map((g) => g.name).join(', '),
      cell: ({ row }) =>
        row.original.permissionGroups.length === 0 ? (
          <span className="text-xs text-gray-500">—</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {row.original.permissionGroups.map((g) => (
              <EzTag key={g.id} label={g.name} />
            ))}
          </div>
        ),
    },
    {
      id: 'technicalGroup',
      header: 'Grupo de atendentes',
      size: 180,
      meta: { hideBelowSm: true },
      accessorFn: (u) => u.technicalGroup?.name ?? '',
      cell: ({ row }) =>
        row.original.technicalGroup ? (
          <EzTag label={row.original.technicalGroup.name} variant="petroleum" />
        ) : (
          <span className="text-xs text-gray-500">—</span>
        ),
    },
    {
      id: 'role',
      header: 'Tipo',
      size: 170,
      meta: { hideBelowSm: true },
      accessorFn: (u) => ROLE_LABELS[u.role] ?? u.role,
      cell: ({ row }) => (
        <EzTag
          label={ROLE_LABELS[row.original.role] ?? row.original.role}
          variant="gray"
        />
      ),
    },
  ];
}
