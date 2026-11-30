import { useEffect, useMemo, useRef, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type {
  Contract,
  ContractInput,
  ContractOrganization,
} from '../../hooks/useContracts';
import { brasiliaDayStartIso } from '../../lib/billingTime';
import { brasiliaDateString, brasiliaTimeString } from '../../lib/brasiliaTime';
import { ActiveTag } from '../ActiveTag';
import { ContractApprovalTag, approvalLabel } from './ContractStateTags';
import {
  EzAlert,
  EzButton,
  EzCheck,
  EzComboBox,
  EzEmptyCard,
  EzEntityGrid,
  EzMoneyInput,
  EzSpinner,
  EzTextInput,
} from '../ds';

export const contractMoney = (value: number | null | undefined) =>
  value == null
    ? 'Não informado'
    : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateLabel = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
    : 'Não informada';
// Horas em pt-BR: vírgula decimal e no máximo duas casas (80 min = 1,33h). Só exibição; o valor salvo é em minutos.
export const hoursLabel = (hours: number) =>
  `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}h`;
const allowance = (c: Contract) =>
  c.includedMinutes != null ? c.includedMinutes / 60 : c.hoursLimit;
// End dates entered in the form include the entire selected civil day.
function validityDay(value?: string | null, end = false): string {
  if (!value) return '';
  if (value.length === 10) return value;
  const instant = new Date(value);
  const isEndBoundary =
    end &&
    brasiliaTimeString(instant) === '00:00' &&
    instant.getUTCSeconds() === 0 &&
    instant.getUTCMilliseconds() === 0;
  return brasiliaDateString(
    new Date(instant.getTime() - (isEndBoundary ? 1 : 0)),
  );
}
function nextDay(day: string): string {
  return new Date(Date.parse(day + 'T00:00:00Z') + 86400000)
    .toISOString()
    .slice(0, 10);
}
export const commercialModalities: Record<string, string> = {
  FIXED_PROJECT: 'Empreito',
  MONTHLY_HOURS: 'Horas Mensais + Excedente',
  HOURLY: 'Horas Avulsas',
};
export const modality = (c: Contract) =>
  commercialModalities[c.type] ||
  (c.type === 'HOURS_LIMIT'
    ? `Pacote: ${allowance(c) == null ? '—h' : hoursLabel(allowance(c) as number)}`
    : 'Cobertura');
// Teto da API para valores em centavos (Int32): acima disso o campo recusa a digitação, em vez de a API recusar o envio.
const MAX_CENTS = 2147483647;
const isLegacy = (c: Contract) => !commercialModalities[c.type];
export const contractApproval = (c: Contract) =>
  approvalLabel({ legacy: isLegacy(c), approved: !!c.approved });

// Larguras (px) das colunas de texto. A tabela da grade usa layout automático: sem um teto em px o texto
// longo estica a coluna além do `size`. O teto é o `size` menos o padding horizontal da célula (32 px).
const COLUMN_SIZE = {
  contract: 180,
  organization: 166,
  modality: 188,
} as const;
const sectionClass = 'grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2';
const wideSectionClass = `${sectionClass} lg:grid-cols-3`;
const legendClass = 'mb-3 text-sm font-semibold text-gray-900';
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
              cell: ({ row }) => dateLabel(row.original.adjustmentDate),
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

export function ContractDetail({
  contract: c,
  showFinancial,
}: {
  contract: Contract;
  showFinancial: boolean;
}) {
  const identification = [
    ['Nome', c.name || 'Sem nome'],
    ['Empresa', c.organization?.name || '—'],
    ['Modalidade', modality(c)],
    ['Status', c.active ? 'Ativo' : 'Inativo'],
    ['Aprovação', contractApproval(c)],
    [
      'Mesas cobertas',
      c.serviceDesks?.map((desk) => desk.name).join(', ') ||
        'Nenhuma mesa vinculada',
    ],
    ...(c.type === 'FIXED_PROJECT'
      ? [
          ['Escopo', c.scope || 'Não informado'],
          ['Estimativa total', hoursLabel((c.estimatedMinutes || 0) / 60)],
        ]
      : []),
  ];
  const validity = [
    [
      'Início da vigência',
      validityDay(c.startsAt).split('-').reverse().join('/') || 'Não informada',
    ],
    [
      'Fim da vigência',
      validityDay(c.endsAt, true).split('-').reverse().join('/') ||
        'Não informada',
    ],
  ];
  const financial = showFinancial
    ? [
        [
          'Valor mensal',
          contractMoney(
            c.monthlyFeeCents != null
              ? c.monthlyFeeCents / 100
              : c.monthlyValue,
          ),
        ],
        ...(c.type === 'FIXED_PROJECT'
          ? [
              [
                'Preço fechado',
                contractMoney(
                  c.fixedPriceCents == null ? null : c.fixedPriceCents / 100,
                ),
              ],
            ]
          : []),
        ...(c.type === 'HOURLY'
          ? [
              [
                'Hora avulsa',
                contractMoney(
                  c.hourlyRateCents == null ? null : c.hourlyRateCents / 100,
                ),
              ],
            ]
          : []),
        [
          'Hora excedente',
          contractMoney(
            c.excessHourlyRateCents == null
              ? null
              : c.excessHourlyRateCents / 100,
          ),
        ],
        ['Reajuste', dateLabel(c.adjustmentDate)],
      ]
    : [];
  // Mesmo padrão fieldset/legend do formulário; o grupo Financeiro só existe com showFinancial.
  const groups: Array<[string, string[][]]> = [
    ['Identificação', identification],
    ['Vigência', validity],
    ...(showFinancial
      ? [['Financeiro', financial] as [string, string[][]]]
      : []),
  ];
  return (
    <div className="space-y-4">
      {(isLegacy(c) || !c.approved || !c.serviceDesks?.length) && (
        <EzAlert variant="warning">
          Novos lançamentos bloqueados até regularizar modalidade, aprovação,
          vigência e mesas do contrato. Dados históricos são preservados.
        </EzAlert>
      )}
      {groups.map(([legend, rows]) => (
        <fieldset key={legend} className="min-w-0">
          <legend className={legendClass}>{legend}</legend>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-gray-500">{label}</dt>
                <dd className="font-medium text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
        </fieldset>
      ))}
      {showFinancial && isLegacy(c) && c.excessHourlyRateCents == null && (
        <EzAlert variant="info">
          Tarifa de excedente não informada. Os excedentes ficam sem valor
          conhecido; o valor mensal não define essa tarifa.
        </EzAlert>
      )}
      {!!c.terms?.length && (
        <section aria-label="Histórico de condições">
          <h3 className="font-semibold">Histórico de condições</h3>
          <ul className="space-y-2">
            {c.terms.map((term) => (
              <li key={term.id} className="rounded border p-3">
                Desde{' '}
                {new Date(term.effectiveFrom).toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                })}
                {term.effectiveTo
                  ? ` até ${new Date(term.effectiveTo).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
                  : ' · vigente'}
                {showFinancial && (
                  <span className="block text-sm">
                    Mensalidade:{' '}
                    {contractMoney(
                      term.monthlyFeeCents == null
                        ? null
                        : term.monthlyFeeCents / 100,
                    )}{' '}
                    · Hora:{' '}
                    {contractMoney(
                      (term.hourlyRateCents ?? term.excessHourlyRateCents) ==
                        null
                        ? null
                        : (term.hourlyRateCents ??
                            term.excessHourlyRateCents ??
                            0) / 100,
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-gray-500">
        Alterações no contrato se aplicam aos novos apontamentos e preservam os
        valores históricos.
      </p>
    </div>
  );
}

export function ContractForm({
  contract: c,
  organizations,
  organizationsLoading,
  organizationsError,
  pending,
  error,
  onSave,
  onCancel,
  onDirtyChange,
}: {
  contract?: Contract;
  organizations: ContractOrganization[];
  organizationsLoading?: boolean;
  organizationsError?: boolean;
  pending?: boolean;
  error?: string;
  onSave: (values: ContractInput) => void;
  onCancel: () => void;
  /** Informa se há alteração não salva em relação aos valores com que o formulário abriu. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [name, setName] = useState(c?.name || '');
  const [organizationId, setOrganizationId] = useState(c?.organizationId || '');
  const [type, setType] = useState(c?.type || 'MONTHLY_HOURS');
  const [active, setActive] = useState(c?.active ?? true);
  const [approved, setApproved] = useState(c?.approved ?? false);
  const [serviceDeskIds, setServiceDeskIds] = useState<string[]>(
    c?.serviceDeskIds || c?.serviceDesks?.map((desk) => desk.id) || [],
  );
  const [scope, setScope] = useState(c?.scope || '');
  const [estimate, setEstimate] = useState(
    c?.estimatedMinutes == null ? '' : String(c.estimatedMinutes / 60),
  );
  // Dinheiro fica em centavos inteiros (null = não informado; 0 é um valor válido).
  const [price, setPrice] = useState<number | null>(c?.fixedPriceCents ?? null);
  const [hourly, setHourly] = useState<number | null>(
    c?.hourlyRateCents ?? null,
  );
  const [effectiveDay, setEffectiveDay] = useState('');
  const desks =
    organizations.find((organization) => organization.id === organizationId)
      ?.serviceDesks || [];
  const [startsAt, setStartsAt] = useState(validityDay(c?.startsAt));
  const [endsAt, setEndsAt] = useState(validityDay(c?.endsAt, true));
  const [adjustmentDate, setAdjustmentDate] = useState(
    c?.adjustmentDate?.slice(0, 10) || '',
  );
  const [hours, setHours] = useState(c ? String(allowance(c) ?? '') : '');
  const [monthly, setMonthly] = useState<number | null>(
    c?.monthlyFeeCents ??
      // Contrato legado: só tem o valor mensal em reais, sem centavos gravados.
      (c?.monthlyValue == null ? null : Math.round(c.monthlyValue * 100)),
  );
  const [rate, setRate] = useState<number | null>(
    c?.excessHourlyRateCents ?? null,
  );
  // Sujo = algum campo difere do que o formulário tinha ao abrir (voltar ao valor original limpa). As mesas
  // entram ordenadas: marcar, desmarcar e marcar de novo muda a ordem, não o conjunto.
  const snapshot = JSON.stringify([
    name,
    organizationId,
    type,
    active,
    approved,
    [...serviceDeskIds].sort(),
    scope,
    estimate,
    price,
    hourly,
    effectiveDay,
    startsAt,
    endsAt,
    adjustmentDate,
    hours,
    monthly,
    rate,
  ]);
  const initialSnapshot = useRef(snapshot);
  const dirty = snapshot !== initialSnapshot.current;
  const dirtyCallback = useRef(onDirtyChange);
  dirtyCallback.current = onDirtyChange;
  useEffect(() => {
    dirtyCallback.current?.(dirty);
  }, [dirty]);
  const [validation, setValidation] = useState('');
  // Cada tentativa que falha conta, mesmo com a mesma mensagem: o alerta fica no topo e o Salvar no fim
  // (a 390 px a 1.500 px dele), então a falha leva o foco e a vista ao alerta.
  const [failed, setFailed] = useState(0);
  const alertRef = useRef<HTMLDivElement>(null);
  const fail = (message: string) => {
    setValidation(message);
    setFailed((count) => count + 1);
  };
  useEffect(() => {
    if (!failed && !error) return;
    alertRef.current?.scrollIntoView?.({ block: 'center' }); // jsdom não implementa, como no EzSelect
    alertRef.current?.focus({ preventScroll: true });
  }, [failed, error]);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!organizationId) {
          fail('Selecione a empresa.');
          return;
        }
        if (startsAt && endsAt && startsAt > endsAt) {
          fail('O fim da vigência deve ser igual ou posterior ao início.');
          return;
        }
        if (
          [hours, estimate]
            .filter((v) => v !== '')
            .some((v) => !Number.isFinite(Number(v)) || Number(v) < 0)
        ) {
          fail('Informe valores não negativos e válidos.');
          return;
        }
        const minutes = hours === '' ? null : Math.round(Number(hours) * 60);
        if (
          (type === 'HOURS_LIMIT' || type === 'MONTHLY_HOURS') &&
          (approved || type === 'HOURS_LIMIT' || hours !== '') &&
          (minutes == null ||
            minutes < 0 ||
            (type === 'HOURS_LIMIT' && minutes === 0) ||
            !Number.isSafeInteger(minutes))
        ) {
          fail(
            type === 'HOURS_LIMIT'
              ? 'Informe uma franquia mensal maior que zero.'
              : 'Informe uma franquia mensal não negativa.',
          );
          return;
        }
        if (
          approved &&
          (!commercialModalities[type] || !startsAt || !serviceDeskIds.length)
        ) {
          fail(
            'Para aprovar, escolha uma modalidade atual, início da vigência e ao menos uma mesa vinculada à empresa.',
          );
          return;
        }
        if (
          approved &&
          serviceDeskIds.some((id) => !desks.some((desk) => desk.id === id))
        ) {
          fail(
            'Remova as mesas que não estão mais vinculadas à empresa antes de aprovar.',
          );
          return;
        }
        if (
          approved &&
          ((type === 'FIXED_PROJECT' &&
            (!scope.trim() ||
              price == null ||
              !estimate ||
              Number(estimate) <= 0)) ||
            (type === 'MONTHLY_HOURS' && (monthly == null || rate == null)) ||
            (type === 'HOURLY' && hourly == null))
        ) {
          fail(
            'Complete as condições comerciais da modalidade antes de aprovar.',
          );
          return;
        }
        setValidation('');
        onSave({
          name: name.trim() || null,
          organizationId,
          type,
          active,
          approved,
          serviceDeskIds,
          scope: type === 'FIXED_PROJECT' ? scope.trim() : null,
          fixedPriceCents: type === 'FIXED_PROJECT' ? price : null,
          estimatedMinutes:
            type === 'FIXED_PROJECT' && estimate !== ''
              ? Math.round(Number(estimate) * 60)
              : null,
          monthlyFeeCents: type === 'MONTHLY_HOURS' ? monthly : null,
          hourlyRateCents: type === 'HOURLY' ? hourly : null,
          ...(effectiveDay
            ? { conditionsEffectiveAt: brasiliaDayStartIso(effectiveDay) }
            : {}),
          startsAt:
            startsAt === validityDay(c?.startsAt)
              ? (c?.startsAt ?? null)
              : startsAt
                ? brasiliaDayStartIso(startsAt)
                : null,
          endsAt:
            endsAt === validityDay(c?.endsAt, true)
              ? (c?.endsAt ?? null)
              : endsAt
                ? brasiliaDayStartIso(nextDay(endsAt))
                : null,
          adjustmentDate:
            adjustmentDate === (c?.adjustmentDate?.slice(0, 10) || '')
              ? (c?.adjustmentDate ?? null)
              : adjustmentDate || null,
          includedMinutes: ['HOURS_LIMIT', 'MONTHLY_HOURS'].includes(type)
            ? minutes
            : null,
          // O campo legado em reais acompanha os centavos (divisão de inteiros: sem arredondar nada).
          monthlyValue: monthly === null ? null : monthly / 100,
          excessHourlyRateCents: rate,
        });
      }}
    >
      {(validation || error) && (
        <div ref={alertRef} tabIndex={-1} className="focus:outline-none">
          <EzAlert variant="error">{validation || error}</EzAlert>
        </div>
      )}
      <fieldset disabled={pending} className="min-w-0 space-y-6">
        <fieldset className="flex min-w-0 flex-wrap gap-x-6 gap-y-2">
          <legend className="sr-only">Situação do contrato</legend>
          <EzCheck
            id="contract-active"
            label="Contrato ativo"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            disabled={pending}
          />
          <EzCheck
            id="contract-approved"
            label="Condições comerciais aprovadas"
            checked={approved}
            onChange={(event) => setApproved(event.target.checked)}
            disabled={pending}
          />
        </fieldset>
        <fieldset className={wideSectionClass}>
          <legend className={legendClass}>Identificação</legend>
          <EzTextInput
            id="contract-name"
            label="Nome do contrato"
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <EzComboBox
            id="contract-organization"
            label="Empresa"
            required
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setServiceDeskIds([]);
            }}
            disabled={organizationsLoading || organizationsError}
          >
            <option value="">
              {organizationsLoading
                ? 'Carregando empresas...'
                : 'Selecione a empresa'}
            </option>
            {c?.organization &&
              !organizations.some((o) => o.id === c.organizationId) && (
                <option value={c.organizationId}>{c.organization.name}</option>
              )}
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </EzComboBox>
          <EzComboBox
            id="contract-type"
            label="Modalidade"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {c && isLegacy(c) && (
              <option value={c.type}>
                {modality(c)} — regularização pendente
              </option>
            )}
            {Object.entries(commercialModalities).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </EzComboBox>
        </fieldset>
        <fieldset className={wideSectionClass}>
          <legend className={legendClass}>Vigência</legend>
          <EzTextInput
            id="contract-start"
            label="Início da vigência"
            type="date"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          <EzTextInput
            id="contract-end"
            label="Fim da vigência"
            message="Inclui todo o dia selecionado, no horário de Brasília."
            type="date"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
          />
          <EzTextInput
            id="contract-adjustment"
            label="Data de reajuste"
            type="date"
            value={adjustmentDate}
            onChange={(e) => setAdjustmentDate(e.target.value)}
          />
        </fieldset>
        <fieldset className={sectionClass}>
          <legend className={legendClass}>Condições comerciais</legend>
          {['HOURS_LIMIT', 'MONTHLY_HOURS'].includes(type) && (
            <EzTextInput
              id="contract-hours"
              label="Franquia mensal (horas)"
              type="number"
              min="0"
              step="0.01"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          )}
          {type === 'FIXED_PROJECT' && (
            <>
              <EzTextInput
                id="contract-scope"
                label="Escopo aprovado"
                value={scope}
                onChange={(event) => setScope(event.target.value)}
              />
              <EzMoneyInput
                id="contract-price"
                label="Preço fechado (R$)"
                max={MAX_CENTS}
                value={price}
                onChange={setPrice}
              />
              <EzTextInput
                id="contract-estimate"
                label="Estimativa total (horas)"
                type="number"
                min="0"
                step="0.01"
                value={estimate}
                onChange={(event) => setEstimate(event.target.value)}
              />
              <p className="text-sm sm:col-span-2">
                A estimativa é global ao projeto. Horas adicionais aumentam o
                custo sem gerar cobrança automática.
              </p>
            </>
          )}
          {type === 'HOURLY' && (
            <EzMoneyInput
              id="contract-hourly"
              label="Hora avulsa (R$)"
              max={MAX_CENTS}
              value={hourly}
              onChange={setHourly}
            />
          )}
          {['HOURS_LIMIT', 'FIXED_COVERAGE', 'MONTHLY_HOURS'].includes(
            type,
          ) && (
            <>
              <EzMoneyInput
                id="contract-monthly"
                label="Valor mensal (R$)"
                max={MAX_CENTS}
                value={monthly}
                onChange={setMonthly}
              />
              <EzMoneyInput
                id="contract-rate"
                label="Hora excedente (R$)"
                max={MAX_CENTS}
                value={rate}
                onChange={setRate}
                message="Tarifa explícita obrigatória para aprovação. Zero é uma tarifa válida."
              />
            </>
          )}
          {c && (
            <EzTextInput
              id="contract-effective"
              label="Novas condições a partir de"
              type="date"
              value={effectiveDay}
              onChange={(event) => setEffectiveDay(event.target.value)}
              message="Informe a vigência de um aditivo. Apontamentos anteriores não são recalculados."
            />
          )}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={legendClass}>Mesas de serviços cobertas</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {serviceDeskIds
              .filter((id) => !desks.some((desk) => desk.id === id))
              .map((id) => (
                <EzCheck
                  key={id}
                  id={`contract-desk-${id}`}
                  label={`Mesa não vinculada à empresa (${
                    c?.serviceDesks?.find((desk) => desk.id === id)?.name || id
                  }) — remova para regularizar`}
                  labelClassName="text-amber-700"
                  checked
                  onChange={() =>
                    setServiceDeskIds(
                      serviceDeskIds.filter((selected) => selected !== id),
                    )
                  }
                  disabled={pending}
                />
              ))}
            {desks.length ? (
              desks.map((desk) => (
                <EzCheck
                  key={desk.id}
                  id={`contract-desk-${desk.id}`}
                  label={desk.name}
                  checked={serviceDeskIds.includes(desk.id)}
                  onChange={(event) =>
                    setServiceDeskIds(
                      event.target.checked
                        ? [...serviceDeskIds, desk.id]
                        : serviceDeskIds.filter((id) => id !== desk.id),
                    )
                  }
                  disabled={pending}
                />
              ))
            ) : (
              <p className="text-sm text-gray-500">
                Selecione uma empresa com mesas explicitamente vinculadas. Sem
                esse vínculo, novos lançamentos ficam bloqueados.
              </p>
            )}
          </div>
        </fieldset>
      </fieldset>
      {organizationsError && (
        <EzAlert variant="error">
          Erro ao carregar empresas. Feche o formulário e tente novamente.
        </EzAlert>
      )}
      <div className="flex justify-end gap-3">
        <EzButton
          type="button"
          variant="secondary"
          label="Cancelar"
          onClick={onCancel}
          disabled={pending}
        />
        <EzButton
          type="submit"
          label={pending ? 'Salvando...' : 'Salvar contrato'}
          disabled={pending || organizationsLoading || organizationsError}
        />
      </div>
    </form>
  );
}
