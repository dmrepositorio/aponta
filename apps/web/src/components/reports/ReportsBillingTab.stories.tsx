import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ReportsBillingTab } from './ReportsBillingTab';
import type { SortState } from './ReportsSortableTable';

function entry(
  contract: string,
  kind: string,
  amountCents: number | null,
  source = '',
  minutes = 0,
) {
  return {
    period: kind === 'Empreitada sem competência' ? 'A definir' : '2026-11',
    contract,
    kind,
    amountCents,
    source,
    minutes,
  };
}
const clients = [
  {
    organizationId: 'oficina',
    organizationName: 'Oficina do Sul',
    billableMinutes: 300,
    nonBillableMinutes: 30,
    coveredMinutes: 60,
    excessMinutes: 120,
    totalValueCents: 710000,
    monthlyFeeCents: 600000,
    unknownValuationCount: 0,
    entries: [
      entry('Suporte', 'Mensalidade', 500000),
      entry('Infraestrutura', 'Mensalidade', 100000),
      entry('Suporte', 'Franquia', 0, 'AP-001', 60),
      entry('Suporte', 'Excedente', 80000, 'AP-002', 120),
      entry('Consultoria', 'Atendimento', 30000, 'AP-003', 120),
      entry('Suporte', 'Garantia', 0, 'AP-004', 30),
    ],
  },
  {
    organizationId: 'agua',
    organizationName: 'Água & Luz',
    billableMinutes: 0,
    nonBillableMinutes: 0,
    coveredMinutes: 0,
    excessMinutes: 0,
    totalValueCents: 100000,
    quarterlyBilling: true,
    monthlyFeeCents: 100000,
    unknownValuationCount: 0,
    entries: [entry('Monitoramento', 'Mensalidade', 100000)],
  },
  {
    organizationId: 'centro',
    organizationName:
      'Centro de Operações e Serviços Compartilhados de São Paulo',
    billableMinutes: 120,
    nonBillableMinutes: 0,
    coveredMinutes: 0,
    excessMinutes: 0,
    totalValueCents: 0,
    unknownValuationCount: 1,
    entries: [
      entry('Integração', 'Empreitada sem competência', null),
      entry('Sem contrato', 'Atendimento', null, 'AP-005', 120),
    ],
  },
];
export function BillingExample() {
  const [order, setOrder] = useState<SortState>(null);
  const [filters, setFilters] = useState({ de: '2026-11', ate: '2026-12' });
  const { de, ate } = filters;
  const inPeriod = (!de || de <= '2026-11') && (!ate || ate > '2026-11');
  return (
    <ReportsBillingTab
      billingSort={order}
      setBillingSort={setOrder}
      billingQ={{
        data: inPeriod ? clients : [],
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: async () => {
          throw new Error('Exemplo local');
        },
      }}
      contractsQ={{ data: [] }}
      contractId=""
      startMonth={de}
      endMonth={ate}
      rangeInvalid={!!ate && de > ate}
      updateParams={(patch) => setFilters({ ...filters, ...patch })}
    />
  );
}

export default {
  title: 'Relatórios/Faturamento Base',
  component: BillingExample,
  excludeStories: ['BillingExample'],
} satisfies Meta<typeof BillingExample>;
export const PorCliente: StoryObj<typeof BillingExample> = {};
