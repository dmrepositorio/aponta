import type { ColumnDef } from '@tanstack/react-table';
import { formatCnpj, formatCpf } from '../../lib/documents';
import { ActiveTag } from '../ActiveTag';
import { OrgInlineEdit } from './OrgInlineEdit';
import type { Organization } from './organizationsPageTypes';
import type { useOrganizationInlinePatchMutation } from './useOrganizationInlinePatchMutation';

interface OrganizationColumnsOptions {
  openDetail: (orgId: string) => void;
  inlinePatchMutation: Pick<
    ReturnType<
      typeof useOrganizationInlinePatchMutation
    >['inlinePatchMutation'],
    'mutate'
  >;
}

/** Colunas principais da grade de clientes. A tela mostra estas e depois as complementares, nesta ordem. */
export function buildOrganizationMainColumns({
  openDetail,
  inlinePatchMutation,
}: OrganizationColumnsOptions): ColumnDef<Organization>[] {
  return [
    {
      accessorKey: 'name',
      header: 'Nome',
      size: 165,
      meta: { truncate: true },
      cell: ({ row }) => (
        <button
          type="button"
          aria-label={`Abrir cadastro de ${row.original.name}`}
          onClick={() => openDetail(row.original.id)}
          className="ez-focus ez-touch-target block max-w-full truncate text-left text-xs font-medium text-brand-700 hover:underline cursor-pointer"
        >
          {row.original.name}
        </button>
      ),
    },
    {
      accessorKey: 'legalName',
      header: 'Razão Social',
      size: 240,
      meta: { truncate: true, hideBelowSm: true },
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="legalName"
          value={row.original.legalName || ''}
          placeholder="Razão Social"
          className="max-w-full text-xs text-gray-900 [&>span]:truncate"
          onChange={(val) => {
            if (val !== (row.original.legalName || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { legalName: val.trim() },
              });
            }
          }}
        />
      ),
    },
    {
      id: 'document',
      header: 'CPF / CNPJ',
      size: 180,
      meta: { hideBelowSm: true },
      cell: ({ row }) => {
        const isCpf = row.original.documentType === 'CPF';
        const doc = isCpf ? row.original.cpf : row.original.cnpj;
        return (
          <OrgInlineEdit
            orgId={row.original.id}
            field={isCpf ? 'cpf' : 'cnpj'}
            value={doc ? (isCpf ? formatCpf(doc) : formatCnpj(doc)) : ''}
            placeholder={isCpf ? 'CPF' : 'CNPJ'}
            className="font-mono text-xs text-gray-700 whitespace-nowrap"
            onChange={(val) => {
              const digits = val.replace(/\D/g, '');
              if (digits !== (doc || '').replace(/\D/g, '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: isCpf ? { cpf: digits } : { cnpj: digits },
                });
              }
            }}
          />
        );
      },
    },
    {
      id: 'status',
      header: 'Status',
      size: 115,
      accessorFn: (org) => (org.active === false ? 'Inativo' : 'Ativo'),
      cell: ({ row }) => <ActiveTag active={row.original.active !== false} />,
    },
    {
      id: 'clientes',
      header: 'Usuários',
      size: 90,
      meta: { align: 'right' },
      cell: ({ row }) => (
        <span className="text-xs text-gray-500">
          {row.original._count?.users || 0}
        </span>
      ),
    },
  ];
}

/** Colunas complementares, ocultas por padrão na configuração da tela. */
export function buildOrganizationExtraColumns({
  inlinePatchMutation,
}: Pick<
  OrganizationColumnsOptions,
  'inlinePatchMutation'
>): ColumnDef<Organization>[] {
  return [
    {
      accessorKey: 'stateRegistration',
      header: 'Inscrição Estadual',
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="stateRegistration"
          value={row.original.stateRegistration || ''}
          placeholder="IE"
          className="text-xs text-gray-600"
          onChange={(val) => {
            if (val !== (row.original.stateRegistration || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { stateRegistration: val.trim() },
              });
            }
          }}
        />
      ),
    },
    {
      accessorKey: 'municipalRegistration',
      header: 'Inscrição Municipal',
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="municipalRegistration"
          value={row.original.municipalRegistration || ''}
          placeholder="IM"
          className="text-xs text-gray-600"
          onChange={(val) => {
            if (val !== (row.original.municipalRegistration || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { municipalRegistration: val.trim() },
              });
            }
          }}
        />
      ),
    },
    {
      accessorKey: 'workFolder',
      header: 'Pasta de Trabalho',
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="workFolder"
          value={row.original.workFolder || ''}
          placeholder="/pasta"
          className="text-xs font-mono text-gray-500"
          onChange={(val) => {
            if (val !== (row.original.workFolder || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { workFolder: val.trim() },
              });
            }
          }}
        />
      ),
    },
    {
      accessorKey: 'serviceType',
      header: 'Perfil',
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="serviceType"
          value={row.original.serviceType || ''}
          placeholder="Perfil"
          className="text-xs text-gray-600"
          onChange={(val) => {
            if (val !== (row.original.serviceType || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { serviceType: val.trim() },
              });
            }
          }}
        />
      ),
    },
    {
      accessorKey: 'healthStatus',
      header: 'Saúde',
      cell: ({ row }) => (
        <OrgInlineEdit
          orgId={row.original.id}
          field="healthStatus"
          value={row.original.healthStatus || ''}
          placeholder="Saúde"
          className="text-xs text-gray-600"
          onChange={(val) => {
            if (val !== (row.original.healthStatus || '')) {
              inlinePatchMutation.mutate({
                id: row.original.id,
                data: { healthStatus: val.trim() },
              });
            }
          }}
        />
      ),
    },
  ];
}
