import type { Contract } from '../../hooks/useContracts';
import { EzAlert } from '../ds';
import { ContractTermsHistory } from './ContractTermsHistory';
import {
  contractApproval,
  contractDateLabel,
  contractMoney,
  hoursLabel,
  isLegacyContract,
  modality,
} from './contractLabels';
import { contractLegendClass } from './contractSectionClasses';
import { contractValidityDay } from './contractValidityDays';

function contractIdentificationRows(c: Contract): string[][] {
  return [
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
}

function contractFinancialRows(c: Contract): string[][] {
  return [
    [
      'Valor mensal',
      contractMoney(
        c.monthlyFeeCents != null ? c.monthlyFeeCents / 100 : c.monthlyValue,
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
        c.excessHourlyRateCents == null ? null : c.excessHourlyRateCents / 100,
      ),
    ],
    ['Reajuste', contractDateLabel(c.adjustmentDate)],
  ];
}

export function ContractDetail({
  contract: c,
  showFinancial,
}: {
  contract: Contract;
  showFinancial: boolean;
}) {
  const identification = contractIdentificationRows(c);
  const validity = [
    [
      'Início da vigência',
      contractValidityDay(c.startsAt).split('-').reverse().join('/') ||
        'Não informada',
    ],
    [
      'Fim da vigência',
      contractValidityDay(c.endsAt, true).split('-').reverse().join('/') ||
        'Não informada',
    ],
  ];
  const financial = showFinancial ? contractFinancialRows(c) : [];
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
      {(isLegacyContract(c) || !c.approved || !c.serviceDesks?.length) && (
        <EzAlert variant="warning">
          Novos lançamentos bloqueados até regularizar modalidade, aprovação,
          vigência e mesas do contrato. Dados históricos são preservados.
        </EzAlert>
      )}
      {groups.map(([legend, rows]) => (
        <fieldset key={legend} className="min-w-0">
          <legend className={contractLegendClass}>{legend}</legend>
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
      {showFinancial &&
        isLegacyContract(c) &&
        c.excessHourlyRateCents == null && (
          <EzAlert variant="info">
            Tarifa de excedente não informada. Os excedentes ficam sem valor
            conhecido; o valor mensal não define essa tarifa.
          </EzAlert>
        )}
      {!!c.terms?.length && (
        <ContractTermsHistory terms={c.terms} showFinancial={showFinancial} />
      )}
      <p className="text-sm text-gray-500">
        Alterações no contrato se aplicam aos novos apontamentos e preservam os
        valores históricos.
      </p>
    </div>
  );
}
