import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ReportsBillingTab } from './ReportsBillingTab';
import type { SortState } from './ReportsSortableTable';

const clients = [
  'Oficina do Sul',
  'Água & Luz',
  'Centro de Operações e Serviços Compartilhados de São Paulo',
].map((organizationName, i) => ({
  organizationName,
  organizationId: String(i),
  billableMinutes: 90 + i * 30,
  nonBillableMinutes: 30,
  coveredMinutes: 60,
  excessMinutes: 30 + i * 30,
  totalValueCents: i === 1 ? 0 : 12050 + i * 100,
  unknownValuationCount: i,
}));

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
