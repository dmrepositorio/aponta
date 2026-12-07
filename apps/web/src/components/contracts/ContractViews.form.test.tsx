import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Contract } from '../../hooks/useContracts';
import { ContractForm } from './ContractViews';

// Caracterização (issue 688): fixa o que a tela faz hoje, para a divisão do ContractViews.tsx não mudar nada.
// Complementa ContractForm.test, ContractFormSections.test e ContractsPage.test; não repete o que eles cobrem.

const organizations = [
  {
    id: 'org-1',
    name: 'Empresa Um',
    serviceDesks: [
      { id: 'desk-1', name: 'Suporte' },
      { id: 'desk-2', name: 'Projetos' },
    ],
  },
  { id: 'org-2', name: 'Empresa Dois' },
];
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
const openForm = (contract?: Contract, props = {}) => {
  const onSave = vi.fn();
  const onDirtyChange = vi.fn();
  render(
    <ContractForm
      contract={contract}
      organizations={organizations}
      onSave={onSave}
      onCancel={vi.fn()}
      onDirtyChange={onDirtyChange}
      {...props}
    />,
  );
  return { onSave, onDirtyChange };
};
const fill = (label: string, value: string) =>
  fireEvent.change(
    label === 'Empresa' || label === 'Modalidade'
      ? screen.getByLabelText(new RegExp(`^${label}`), { selector: 'select' })
      : screen.getByLabelText(label),
    { target: { value } },
  );
const save = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Salvar contrato' }));

describe('ContractForm: validações ao salvar', () => {
  const NEGATIVE = 'Informe valores não negativos e válidos.';
  const ALLOWANCE = 'Informe uma franquia mensal não negativa.';
  const LEGACY_ALLOWANCE = 'Informe uma franquia mensal maior que zero.';
  const APPROVAL =
    'Para aprovar, escolha uma modalidade atual, início da vigência e ao menos uma mesa vinculada à empresa.';
  const DESKS =
    'Remova as mesas que não estão mais vinculadas à empresa antes de aprovar.';
  const CONDITIONS =
    'Complete as condições comerciais da modalidade antes de aprovar.';
  const fixedProject: Partial<Contract> = {
    type: 'FIXED_PROJECT',
    scope: 'Implantação',
    fixedPriceCents: 500000,
    estimatedMinutes: 2400,
  };

  it.each<[string, Partial<Contract>, string]>([
    ['empresa vazia', { organizationId: '' }, 'Selecione a empresa.'],
    [
      'fim antes do início',
      { startsAt: '2026-10-02', endsAt: '2026-10-01' },
      'O fim da vigência deve ser igual ou posterior ao início.',
    ],
    ['franquia negativa', { includedMinutes: -60 }, NEGATIVE],
    [
      'estimativa negativa',
      { ...fixedProject, estimatedMinutes: -60 },
      NEGATIVE,
    ],
    ['franquia infinita', { includedMinutes: Infinity }, NEGATIVE],
    ['franquia grande demais', { includedMinutes: 1e17 }, ALLOWANCE],
    [
      'rascunho com franquia grande demais',
      { approved: false, includedMinutes: 1e17 },
      ALLOWANCE,
    ],
    ['aprovado sem franquia', { includedMinutes: null }, ALLOWANCE],
    [
      'legado com franquia zero',
      { type: 'HOURS_LIMIT', approved: false, includedMinutes: 0 },
      LEGACY_ALLOWANCE,
    ],
    [
      'legado sem franquia',
      { type: 'HOURS_LIMIT', approved: false, includedMinutes: null },
      LEGACY_ALLOWANCE,
    ],
    ['legado aprovado', { type: 'FIXED_COVERAGE' }, APPROVAL],
    ['aprovado sem início', { startsAt: null }, APPROVAL],
    ['aprovado sem mesa', { serviceDeskIds: [] }, APPROVAL],
    [
      'aprovado com mesa desvinculada',
      { serviceDeskIds: ['desk-1', 'desk-x'] },
      DESKS,
    ],
    ['mensal sem valor', { monthlyFeeCents: null }, CONDITIONS],
    ['mensal sem excedente', { excessHourlyRateCents: null }, CONDITIONS],
    ['avulso sem tarifa', { type: 'HOURLY' }, CONDITIONS],
    [
      'projeto com escopo em branco',
      { ...fixedProject, scope: '  ' },
      CONDITIONS,
    ],
    [
      'projeto sem preço',
      { ...fixedProject, fixedPriceCents: null },
      CONDITIONS,
    ],
    [
      'projeto sem estimativa',
      { ...fixedProject, estimatedMinutes: null },
      CONDITIONS,
    ],
    [
      'projeto com estimativa zero',
      { ...fixedProject, estimatedMinutes: 0 },
      CONDITIONS,
    ],
  ])('recusa %s', (_caso, overrides, message) => {
    const { onSave } = openForm(contractOf(overrides));
    save();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<Contract>]>([
    ['vigência de um dia só', { startsAt: '2026-10-01', endsAt: '2026-10-01' }],
    ['mensal aprovado com franquia zero', { includedMinutes: 0 }],
    [
      'mensal aprovado com valores zero',
      { monthlyFeeCents: 0, excessHourlyRateCents: 0 },
    ],
    ['avulso aprovado com tarifa zero', { type: 'HOURLY', hourlyRateCents: 0 }],
    [
      'projeto aprovado com preço zero',
      { ...fixedProject, fixedPriceCents: 0 },
    ],
    [
      'rascunho sem franquia, mesa, início nem valores',
      {
        approved: false,
        includedMinutes: null,
        serviceDeskIds: [],
        startsAt: null,
        monthlyFeeCents: null,
        excessHourlyRateCents: null,
      },
    ],
    [
      'rascunho com mesa desvinculada',
      { approved: false, serviceDeskIds: ['desk-x'] },
    ],
    ['rascunho de projeto vazio', { type: 'FIXED_PROJECT', approved: false }],
  ])('aceita %s', (_caso, overrides) => {
    const { onSave } = openForm(contractOf(overrides));
    save();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('limpa o alerta quando a nova tentativa passa', () => {
    const { onSave } = openForm(contractOf({ monthlyFeeCents: null }));
    save();
    expect(screen.getByText(CONDITIONS)).toBeInTheDocument();
    fill('Valor mensal (R$)', '10');
    save();
    expect(screen.queryByText(CONDITIONS)).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

describe('ContractForm: conteúdo enviado', () => {
  // Todos os campos preenchidos: o envio precisa descartar os que não são da modalidade.
  const complete = contractOf({
    name: '  Contrato Base  ',
    scope: ' Implantação ',
    fixedPriceCents: 500000,
    estimatedMinutes: 90,
    hourlyRateCents: 15000,
  });
  const common = {
    name: 'Contrato Base',
    organizationId: 'org-1',
    active: true,
    approved: true,
    serviceDeskIds: ['desk-1'],
    startsAt: complete.startsAt,
    endsAt: complete.endsAt,
    adjustmentDate: complete.adjustmentDate,
    monthlyValue: 1000,
    excessHourlyRateCents: 12000,
    scope: null,
    fixedPriceCents: null,
    estimatedMinutes: null,
    monthlyFeeCents: null,
    hourlyRateCents: null,
    includedMinutes: null,
  };

  it.each([
    ['MONTHLY_HOURS', { includedMinutes: 600, monthlyFeeCents: 100000 }],
    ['HOURLY', { hourlyRateCents: 15000 }],
    [
      'FIXED_PROJECT',
      { scope: 'Implantação', fixedPriceCents: 500000, estimatedMinutes: 90 },
    ],
  ])('%s envia só as condições da própria modalidade', (type, own) => {
    const { onSave } = openForm({ ...complete, type });
    save();
    expect(onSave.mock.calls).toEqual([[{ ...common, type, ...own }]]);
  });

  it.each([
    ['HOURS_LIMIT', 600],
    ['FIXED_COVERAGE', null],
  ])('legado %s em rascunho mantém o tipo', (type, includedMinutes) => {
    const { onSave } = openForm({ ...complete, type, approved: false });
    save();
    expect(onSave.mock.calls).toEqual([
      [{ ...common, type, approved: false, includedMinutes }],
    ]);
  });

  it('projeto em rascunho sem estimativa envia null, e não zero', () => {
    const { onSave } = openForm(
      contractOf({ type: 'FIXED_PROJECT', approved: false }),
    );
    save();
    expect(onSave.mock.calls[0][0].estimatedMinutes).toBeNull();
  });

  it('contrato novo parte de ativo, em rascunho e Horas Mensais, com o resto vazio', () => {
    const { onSave } = openForm();
    expect(
      screen.queryByLabelText('Novas condições a partir de'),
    ).not.toBeInTheDocument();
    fill('Empresa', 'org-1');
    save();
    expect(onSave.mock.calls).toEqual([
      [
        {
          ...common,
          name: null,
          type: 'MONTHLY_HOURS',
          approved: false,
          serviceDeskIds: [],
          startsAt: null,
          endsAt: null,
          adjustmentDate: null,
          monthlyValue: null,
          excessHourlyRateCents: null,
        },
      ],
    ]);
  });

  it('datas trocadas saem no dia de Brasília, com o fim no início do dia seguinte', () => {
    const { onSave } = openForm(complete);
    fill('Início da vigência', '2026-10-05');
    fill('Fim da vigência', '2026-12-31');
    fill('Data de reajuste', '2027-01-15');
    fill('Novas condições a partir de', '2026-11-10');
    save();
    expect(onSave.mock.calls[0][0]).toMatchObject({
      startsAt: '2026-10-05T03:00:00.000Z',
      endsAt: '2027-01-01T03:00:00.000Z',
      adjustmentDate: '2027-01-15',
      conditionsEffectiveAt: '2026-11-10T03:00:00.000Z',
    });
  });

  it('datas apagadas saem como null', () => {
    const { onSave } = openForm({ ...complete, approved: false });
    for (const label of [
      'Início da vigência',
      'Fim da vigência',
      'Data de reajuste',
    ])
      fill(label, '');
    save();
    expect(onSave.mock.calls[0][0]).toMatchObject({
      startsAt: null,
      endsAt: null,
      adjustmentDate: null,
    });
  });

  it('legado sem centavos nem minutos usa o valor em reais e o limite em horas', () => {
    const { onSave } = openForm(
      contractOf({
        type: 'HOURS_LIMIT',
        approved: false,
        monthlyFeeCents: undefined,
        monthlyValue: 19.99,
        includedMinutes: undefined,
        hoursLimit: 1.5,
      }),
    );
    expect(screen.getByLabelText('Franquia mensal (horas)')).toHaveValue(1.5);
    expect(screen.getByLabelText('Valor mensal (R$)')).toHaveValue('R$ 19,99');
    save();
    expect(onSave.mock.calls[0][0]).toMatchObject({
      includedMinutes: 90,
      monthlyValue: 19.99,
    });
  });
});

describe('ContractForm: alteração não salva', () => {
  it.each([
    ['MONTHLY_HOURS', 'Empresa', 'org-2'],
    ['MONTHLY_HOURS', 'Fim da vigência', '2026-12-31'],
    ['MONTHLY_HOURS', 'Data de reajuste', '2027-01-15'],
    ['MONTHLY_HOURS', 'Hora excedente (R$)', '1'],
    ['MONTHLY_HOURS', 'Novas condições a partir de', '2026-11-10'],
    ['HOURLY', 'Hora avulsa (R$)', '1'],
    ['FIXED_PROJECT', 'Escopo aprovado', 'Outro'],
    ['FIXED_PROJECT', 'Preço fechado (R$)', '1'],
    ['FIXED_PROJECT', 'Estimativa total (horas)', '1'],
  ])('%s: mudar %s suja o formulário', (type, label, value) => {
    // Sem mesas marcadas: trocar a empresa limpa as mesas e sujaria o formulário por esse caminho.
    const { onDirtyChange } = openForm(
      contractOf({ type, serviceDeskIds: [] }),
    );
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    fill(label, value);
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it('Contrato ativo e mesas sujam; remarcar em outra ordem limpa', () => {
    const { onDirtyChange } = openForm(
      contractOf({ serviceDeskIds: ['desk-1', 'desk-2'] }),
    );
    for (const label of ['Contrato ativo', 'Suporte']) {
      fireEvent.click(screen.getByLabelText(label));
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);
      fireEvent.click(screen.getByLabelText(label));
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    }
  });
});

describe('ContractForm: empresas e mesas', () => {
  it('sem serviceDeskIds, parte das mesas do contrato', () => {
    openForm(contractOf({ serviceDeskIds: undefined }));
    expect(screen.getByLabelText('Suporte')).toBeChecked();
    expect(screen.getByLabelText('Projetos')).not.toBeChecked();
  });

  it('mostra a mesa desvinculada pelo nome, ou pelo id sem nome, e a remove ao desmarcar', () => {
    const { onSave } = openForm(
      contractOf({
        serviceDeskIds: ['desk-1', 'desk-x', 'desk-y'],
        serviceDesks: [{ id: 'desk-x', name: 'Antiga' }],
      }),
    );
    for (const shown of ['Antiga', 'desk-y'])
      fireEvent.click(
        screen.getByLabelText(
          `Mesa não vinculada à empresa (${shown}) — remova para regularizar`,
        ),
      );
    save();
    expect(onSave.mock.calls[0][0].serviceDeskIds).toEqual(['desk-1']);
  });

  it('trocar a empresa limpa as mesas e, sem vínculo, mostra a orientação', () => {
    const { onSave } = openForm(contractOf({ approved: false }));
    fill('Empresa', 'org-2');
    expect(
      screen.getByText(/Selecione uma empresa com mesas/),
    ).toBeInTheDocument();
    save();
    expect(onSave.mock.calls[0][0]).toMatchObject({
      organizationId: 'org-2',
      serviceDeskIds: [],
    });
  });

  it('mantém a empresa do contrato como opção quando ela não vem na lista', () => {
    openForm(
      contractOf({ organizationId: 'org-9', organization: { name: 'Fora' } }),
    );
    expect(screen.getByRole('combobox', { name: 'Empresa' })).toHaveTextContent(
      'Fora',
    );
  });

  it('erro ao carregar empresas avisa e trava o Salvar', () => {
    openForm(undefined, { organizationsError: true });
    expect(
      screen.getByText(
        'Erro ao carregar empresas. Feche o formulário e tente novamente.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar contrato' }),
    ).toBeDisabled();
  });
});
