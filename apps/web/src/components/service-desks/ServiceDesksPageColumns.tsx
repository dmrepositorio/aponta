// Colunas da grade de Mesas (issue 666).
import type { ColumnDef } from '@tanstack/react-table';
import { EzBadge } from '../ds';
import {
  ServiceDeskActiveTag,
  ServiceDeskReceivingTag,
  inactiveRowText,
} from '../ServiceDeskStateTags';
import type { ServiceDesk } from './serviceDesksPageCommon';

/** Clientes da mesa: lista nova (`organizations`) ou o vínculo único legado (`organization`). */
function deskClientNames(desk: ServiceDesk): string[] {
  const names = desk.organizations?.map((org) => org.name) ?? [];
  return names.length > 0
    ? names
    : desk.organization
      ? [desk.organization.name]
      : [];
}

export function serviceDeskColumns(
  onSelect: (deskId: string) => void,
): ColumnDef<ServiceDesk>[] {
  // Mesa inativa: texto da linha mais fraco (ver inactiveRowText; gray-400 reprova 4,5:1).
  const rowText = (desk: ServiceDesk) =>
    desk.active === false ? inactiveRowText : '';
  return [
    {
      accessorKey: 'name',
      header: 'Nome',
      size: 140,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => onSelect(row.original.id)}
          title={row.original.name}
          className={`block max-w-full truncate text-left font-medium hover:underline ${
            rowText(row.original) || 'text-brand-700'
          }`}
        >
          {row.original.name}
        </button>
      ),
    },
    {
      accessorKey: 'displayName',
      header: 'Nome de exibição',
      size: 200,
      cell: ({ row }) => (
        <span
          title={row.original.displayName || undefined}
          className={`block max-w-full truncate ${rowText(row.original)}`}
        >
          {row.original.displayName || '—'}
        </span>
      ),
    },
    {
      id: 'active',
      header: 'Ativa',
      size: 100,
      cell: ({ row }) => (
        <ServiceDeskActiveTag active={row.original.active !== false} />
      ),
    },
    {
      id: 'accepting',
      header: 'Recebendo',
      size: 130,
      cell: ({ row }) => (
        <ServiceDeskReceivingTag
          receiving={row.original.acceptingNewTickets !== false}
        />
      ),
    },
    {
      id: 'organization',
      header: 'Clientes',
      size: 150,
      cell: ({ row }) => {
        const names = deskClientNames(row.original);
        if (names.length === 0) {
          return <span className={rowText(row.original) || undefined}>—</span>;
        }
        const all = names.join(', ');
        return (
          <span
            title={all}
            className="flex max-w-full items-center gap-1.5 whitespace-nowrap"
          >
            <span className={`truncate ${rowText(row.original)}`}>
              {names[0]}
            </span>
            {names.length > 1 && (
              <EzBadge
                size="small"
                title={all}
                colorClass={`bg-gray-90 shrink-0 ${rowText(row.original) || 'text-gray-700'}`}
              >{`+${names.length - 1}`}</EzBadge>
            )}
          </span>
        );
      },
    },
    {
      id: 'agents',
      header: 'Agentes',
      size: 110,
      cell: ({ row }) => (
        <span className={rowText(row.original) || undefined}>
          {row.original.agents?.length ?? 0}
        </span>
      ),
    },
  ];
}
