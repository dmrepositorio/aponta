import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { Contract } from '../../hooks/useContracts';
import { ActiveTag } from '../ActiveTag';
import { EzAlert, EzEmptyCard, EzEntityGrid, EzSpinner } from '../ds';
import { ContractApprovalTag } from './ContractStateTags';
import {
  contractApproval,
  contractDateLabel,
  contractMoney,
  modality,
} from './contractLabels';

// Larguras (px) das colunas de texto. A tabela da grade usa layout automático: sem um teto em px o texto
// longo estica a coluna além do `size`. O teto é o `size` menos o padding horizontal da célula (32 px).
const COLUMN_SIZE = {
  contract: 180,
  organization: 166,
  modality: 188,
} as const;
const textMaxWidth = (size: number) => ({ maxWidth: size - 32 });

function TruncatedText({ value, size }: { value: string; size: number }) {
  return (
    <span title={value} style={textMaxWidth(size)} className="block truncate">
      {value}
    </span>
  );
}

export function ContractList({
  contracts = [],
  showFinancial,
  loading,
  error,
  onDetail,
  selectable,
  onSelectionChange,
  density,
  initialColumnVisibility,
}: {
  contracts?: Contract[];
  showFinancial: boolean;
  loading?: boolean;
  error?: boolean;
  onDetail: (id: string) => void;
  selectable?: boolean;
  onSelectionChange?: (rows: Contract[]) => void;
  density?: 'compact' | 'comfortable';
  initialColumnVisibility?: Record<string, boolean>;
}) {
  const columns = useMemo<ColumnDef<Contract>[]>(
    () => [
      {
        id: 'contract',
        header: 'Contrato',
        size: COLUMN_SIZE.contract,
        accessorFn: (c) => c.name || 'Sem nome',
        // O nome é a ação principal da linha: fica na primeira coluna de dados, sempre à vista.
        cell: ({ row }) => {
          const c = row.original;
          const label = c.name || 'Sem nome';
          return (
            <button
              type="button"
              title={label}
              aria-label={`Ver detalhes ${
                c.name
                  ? label
                  : [label, c.organization?.name].filter(Boolean).join(', ')
              }`}
              onClick={() => onDetail(c.id)}
              style={textMaxWidth(COLUMN_SIZE.contract)}
              className="block truncate rounded-sm text-left font-medium text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              {label}
            </button>
          );
        },
      },
      {
        id: 'organization',
        header: 'Empresa',
        size: COLUMN_SIZE.organization,
        accessorFn: (c) => c.organization?.name || '—',
        cell: ({ getValue }) => (
          <TruncatedText
            value={getValue<string>()}
            size={COLUMN_SIZE.organization}
          />
        ),
      },
      {
        id: 'modality',
        header: 'Modalidade',
        size: COLUMN_SIZE.modality,
        accessorFn: (c) => modality(c),
        cell: ({ getValue }) => (
          <TruncatedText
            value={getValue<string>()}
            size={COLUMN_SIZE.modality}
          />
        ),
      },
      {
        id: 'situation',
        header: 'Situação',
        size: 300,
        accessorFn: (c) =>
          `${c.active ? 'Ativo' : 'Inativo'} · ${contractApproval(c)}`,
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <ActiveTag active={row.original.active} />
            <ContractApprovalTag state={contractApproval(row.original)} />
          </span>
        ),
      },
      ...(showFinancial
        ? ([
            {
              id: 'monthlyValue',
              header: 'Valor mensal',
              size: 156,
              cell: ({ row }) =>
                contractMoney(
                  row.original.monthlyFeeCents != null
                    ? row.original.monthlyFeeCents / 100
                    : row.original.monthlyValue,
                ),
            },
            {
              id: 'excessHourlyRate',
              header: 'Hora excedente',
              size: 130,
              cell: ({ row }) =>
                contractMoney(
                  row.original.excessHourlyRateCents == null
                    ? null
                    : row.original.excessHourlyRateCents / 100,
                ),
            },
            {
              id: 'adjustmentDate',
              header: 'Reajuste',
              size: 120,
              cell: ({ row }) => contractDateLabel(row.original.adjustmentDate),
            },
          ] as ColumnDef<Contract>[])
        : []),
    ],
    [showFinancial, onDetail],
  );

  if (loading) return <EzSpinner label="Carregando contratos..." />;
  if (error)
    return <EzAlert variant="error">Erro ao carregar os contratos.</EzAlert>;
  if (!contracts.length)
    return <EzEmptyCard title="Nenhum contrato encontrado." />;
  return (
    <EzEntityGrid
      tableLabel="Contratos"
      columns={columns}
      data={contracts}
      selectable={selectable}
      onSelectionChange={onSelectionChange}
      onRowDoubleClick={(c) => onDetail(c.id)}
      density={density}
      initialColumnVisibility={initialColumnVisibility}
    />
  );
}
