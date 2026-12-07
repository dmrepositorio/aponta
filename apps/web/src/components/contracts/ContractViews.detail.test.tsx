import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Contract } from '../../hooks/useContracts';
import { ContractDetail, ContractList } from './ContractViews';

// Caracterização (issue 688): fixa o que a tela faz hoje, para a divisão do ContractViews.tsx não mudar nada.
// Complementa ContractForm.test, ContractFormSections.test e ContractsPage.test; não repete o que eles cobrem.

const contractOf = (overrides: Partial<Contract> = {}): Contract => ({
  id: 'c1',
  name: 'Contrato Base',
  organizationId: 'org-1',
  organization: { name: 'Empresa Um' },
  type: 'MONTHLY_HOURS',
  active: true,
  approved: true,
  serviceDeskIds: ['desk-1'],
  serviceDesks: [{ id: 'desk-1', name: 'Suporte' }],
  includedMinutes: 600,
  monthlyFeeCents: 100000,
  excessHourlyRateCents: 12000,
  startsAt: '2026-10-01T03:00:00.000Z',
  endsAt: '2026-11-01T03:00:00.000Z',
  adjustmentDate: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-01-01',
  ...overrides,
});
// O Intl separa "R$" do número com espaço não separável.
const textOf = (element: HTMLElement) =>
  (element.textContent ?? '').replace(/\u00a0/g, ' ');
const detailValue = (label: string) =>
  textOf(screen.getByText(label).nextElementSibling as HTMLElement);

describe('ContractDetail: valores', () => {
  it.each<[string, Partial<Contract>, string, string]>([
    ['mensal em centavos', {}, 'Valor mensal', 'R$ 1.000,00'],
    [
      'mensal legado em reais',
      { monthlyFeeCents: null, monthlyValue: 19.99 },
      'Valor mensal',
      'R$ 19,99',
    ],
    ['excedente', {}, 'Hora excedente', 'R$ 120,00'],
    [
      'excedente vazio',
      { excessHourlyRateCents: null },
      'Hora excedente',
      'Não informado',
    ],
    ['reajuste', {}, 'Reajuste', '01/12/2026'],
    ['reajuste vazio', { adjustmentDate: null }, 'Reajuste', 'Não informada'],
    [
      'preço fechado',
      { type: 'FIXED_PROJECT', fixedPriceCents: 500000 },
      'Preço fechado',
      'R$ 5.000,00',
    ],
    [
      'preço fechado vazio',
      { type: 'FIXED_PROJECT' },
      'Preço fechado',
      'Não informado',
    ],
    [
      'hora avulsa',
      { type: 'HOURLY', hourlyRateCents: 15000 },
      'Hora avulsa',
      'R$ 150,00',
    ],
    ['hora avulsa vazia', { type: 'HOURLY' }, 'Hora avulsa', 'Não informado'],
    [
      'estimativa',
      { type: 'FIXED_PROJECT', estimatedMinutes: 80 },
      'Estimativa total',
      '1,33h',
    ],
    [
      'início em data civil',
      { startsAt: '2026-10-07' },
      'Início da vigência',
      '07/10/2026',
    ],
  ])('mostra %s', (_caso, overrides, label, expected) => {
    render(<ContractDetail contract={contractOf(overrides)} showFinancial />);
    expect(detailValue(label)).toBe(expected);
  });

  it('separa por vírgula as mesas cobertas', () => {
    const serviceDesks = [
      { id: 'desk-1', name: 'Suporte' },
      { id: 'desk-2', name: 'Projetos' },
    ];
    render(
      <ContractDetail contract={contractOf({ serviceDesks })} showFinancial />,
    );
    expect(detailValue('Mesas cobertas')).toBe('Suporte, Projetos');
  });

  it('avisa o bloqueio de lançamentos no legado, no não aprovado e no sem mesas, e só neles', () => {
    const blocked = /Novos lançamentos bloqueados/;
    const { rerender } = render(
      <ContractDetail contract={contractOf()} showFinancial />,
    );
    expect(screen.queryByText(blocked)).not.toBeInTheDocument();
    for (const overrides of [
      { type: 'HOURS_LIMIT' },
      { approved: false },
      { serviceDesks: [] },
      { serviceDesks: undefined },
    ]) {
      rerender(
        <ContractDetail contract={contractOf(overrides)} showFinancial />,
      );
      expect(screen.getByText(blocked)).toBeInTheDocument();
    }
  });

  it('avisa a tarifa de excedente ausente só no legado e com acesso financeiro', () => {
    const warning = /Tarifa de excedente não informada/;
    const legacy = contractOf({
      type: 'HOURS_LIMIT',
      excessHourlyRateCents: null,
    });
    const { rerender } = render(
      <ContractDetail contract={legacy} showFinancial />,
    );
    expect(screen.getByText(warning)).toBeInTheDocument();
    for (const [contract, showFinancial] of [
      [legacy, false],
      [{ ...legacy, type: 'MONTHLY_HOURS' }, true],
      [{ ...legacy, excessHourlyRateCents: 0 }, true],
    ] as const) {
      rerender(
        <ContractDetail contract={contract} showFinancial={showFinancial} />,
      );
      expect(screen.queryByText(warning)).not.toBeInTheDocument();
    }
  });

  it('lista o histórico no horário de Brasília e só mostra valores com acesso financeiro', () => {
    const contract = contractOf({
      terms: [
        {
          id: 't1',
          effectiveFrom: '2026-01-01T03:00:00.000Z',
          effectiveTo: '2026-06-01T03:00:00.000Z',
          monthlyFeeCents: 90000,
          hourlyRateCents: 15000,
          excessHourlyRateCents: 11000,
        },
        {
          id: 't2',
          effectiveFrom: '2026-06-01T03:00:00.000Z',
          excessHourlyRateCents: 12000,
        },
        { id: 't3', effectiveFrom: '2026-07-01T03:00:00.000Z' },
      ],
    });
    const history = () =>
      within(screen.getByRole('region', { name: 'Histórico de condições' }))
        .getAllByRole('listitem')
        .map(textOf);
    const periods = [
      'Desde 01/01/2026, 00:00:00 até 01/06/2026, 00:00:00',
      'Desde 01/06/2026, 00:00:00 · vigente',
      'Desde 01/07/2026, 00:00:00 · vigente',
    ];
    const { rerender } = render(
      <ContractDetail contract={contract} showFinancial />,
    );
    expect(history()).toEqual([
      `${periods[0]}Mensalidade: R$ 900,00 · Hora: R$ 150,00`,
      `${periods[1]}Mensalidade: Não informado · Hora: R$ 120,00`,
      `${periods[2]}Mensalidade: Não informado · Hora: Não informado`,
    ]);
    rerender(<ContractDetail contract={contract} showFinancial={false} />);
    expect(history()).toEqual(periods);
  });
});

describe('ContractList: ordenação', () => {
  it('ordena a Situação por ativo e, dentro dele, pela aprovação', async () => {
    render(
      <ContractList
        contracts={[
          contractOf({ id: 'c1', name: 'Parado', active: false }),
          contractOf({ id: 'c2', name: 'Rascunhado', approved: false }),
          contractOf({ id: 'c3', name: 'Vigente' }),
        ]}
        showFinancial={false}
        onDetail={vi.fn()}
      />,
    );
    await act(async () => undefined);
    const names = () =>
      screen
        .getAllByRole('button', { name: /^Ver detalhes/ })
        .map((button) => button.textContent);
    expect(names()).toEqual(['Parado', 'Rascunhado', 'Vigente']);
    fireEvent.click(screen.getByText('Situação'));
    await act(async () => undefined);
    expect(names()).toEqual(['Vigente', 'Rascunhado', 'Parado']);
  });
});

describe('ContractList: largura do texto', () => {
  it('limita o texto longo à largura da coluna menos o padding da célula', async () => {
    render(
      <ContractList
        contracts={[contractOf()]}
        showFinancial={false}
        onDetail={vi.fn()}
      />,
    );
    await act(async () => undefined);
    expect(
      ['Contrato Base', 'Empresa Um', 'Horas Mensais + Excedente'].map(
        (title) => screen.getByTitle(title).style.maxWidth,
      ),
    ).toEqual(['148px', '134px', '156px']);
  });
});

describe('ContractList: colunas financeiras', () => {
  const rowsOf = async (showFinancial: boolean) => {
    render(
      <ContractList
        contracts={[
          contractOf(),
          contractOf({
            id: 'c2',
            monthlyFeeCents: null,
            monthlyValue: 19.99,
            excessHourlyRateCents: null,
            adjustmentDate: null,
          }),
        ]}
        showFinancial={showFinancial}
        onDetail={vi.fn()}
      />,
    );
    // A grade termina de montar depois do primeiro render.
    await act(async () => undefined);
    return within(screen.getByRole('table', { name: 'Contratos' }))
      .getAllByRole('row')
      .map(textOf);
  };

  it('mostra valor mensal, hora excedente e reajuste, com os vazios por extenso', async () => {
    const [header, cents, legacy] = await rowsOf(true);
    expect(header).toMatch(/Valor mensal.*Hora excedente.*Reajuste/);
    expect(cents).toMatch(/R\$ 1\.000,00R\$ 120,0001\/12\/2026$/);
    expect(legacy).toMatch(/R\$ 19,99Não informadoNão informada$/);
  });

  it('sem acesso financeiro não mostra nenhum valor', async () => {
    expect((await rowsOf(false)).join()).not.toMatch(
      /R\$|Valor mensal|Hora excedente|Reajuste/,
    );
  });
});
