import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CommercialResultTable,
  type CommercialResult,
} from './CommercialReport';

const project: CommercialResult = {
  contractId: 'project',
  contractName: 'API aprovada',
  organizationId: 'organization',
  organizationName: 'Empresa demonstração',
  type: 'FIXED_PROJECT',
  period: 'all',
  effortMinutes: 600,
  bonusMinutes: 120,
  knownCostCents: 100000,
  unknownCostMinutes: 0,
  incrementalRevenueCents: 0,
  unknownRevenueMinutes: 0,
  fixedRevenueCents: 500000,
  totalRevenueCents: 500000,
  resultCents: 400000,
  status: 'PROJECT_PARTIAL',
  estimatedMinutes: 2400,
  remainingEstimateMinutes: 1800,
  projectPriceCents: 500000,
  hasIncompleteCosts: false,
};
const meta = {
  title: 'Contratos/Resultado gerencial',
  component: CommercialResultTable,
  args: { rows: [project] },
} satisfies Meta<typeof CommercialResultTable>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SaldoParcialEmpreito: Story = {};
export const CustoDesconhecido: Story = {
  args: {
    rows: [
      {
        ...project,
        resultCents: null,
        hasIncompleteCosts: true,
        unknownCostMinutes: 120,
      },
    ],
  },
};
export const MesParcialSemRateioPresumido: Story = {
  args: {
    rows: [
      {
        ...project,
        type: 'MONTHLY_HOURS',
        period: '2026-10',
        totalRevenueCents: null,
        fixedRevenueCents: null,
        resultCents: null,
        status: 'PARTIAL_MONTH_REVENUE_PENDING',
      },
    ],
  },
};

export const CompararContratos: Story = {
  args: {
    rows: [
      {
        ...project,
        contractName: 'Implantação do portal',
        organizationName: 'Grupo Alameda',
        effortMinutes: 605,
        bonusMinutes: 80,
        remainingEstimateMinutes: 1795,
      },
      {
        ...project,
        contractId: 'monthly',
        contractName: 'Suporte mensal',
        organizationName: 'Oficina São João',
        type: 'MONTHLY_HOURS',
        period: '2026-11',
        effortMinutes: 80,
        bonusMinutes: 0,
        remainingEstimateMinutes: null,
        knownCostCents: 165000,
        fixedRevenueCents: 120000,
        incrementalRevenueCents: 15000,
        totalRevenueCents: 135000,
        resultCents: -30000,
        status: 'COMPLETE',
      },
      {
        ...project,
        contractId: 'support',
        contractName: 'Atendimento avulso',
        organizationName: 'Central de Operações e Serviços Compartilhados',
        type: 'HOURLY',
        period: '2026-11',
        effortMinutes: 150,
        bonusMinutes: 15,
        remainingEstimateMinutes: null,
        knownCostCents: 48000,
        unknownCostMinutes: 45,
        hasIncompleteCosts: true,
        fixedRevenueCents: null,
        incrementalRevenueCents: 73000,
        totalRevenueCents: 73000,
        resultCents: null,
        status: 'COMPLETE',
      },
      {
        ...project,
        contractId: 'integrations',
        contractName: 'Integrações',
        organizationName: 'Grupo Alameda',
        type: 'MONTHLY_HOURS',
        period: '2026-11',
        effortMinutes: 120,
        bonusMinutes: 0,
        remainingEstimateMinutes: null,
        knownCostCents: 35000,
        fixedRevenueCents: 35000,
        totalRevenueCents: 35000,
        resultCents: 0,
        status: 'COMPLETE',
      },
    ],
  },
};
