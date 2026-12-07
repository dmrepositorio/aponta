import type { Contract } from '../../hooks/useContracts';
import { contractMoney } from './contractLabels';

export function ContractTermsHistory({
  terms,
  showFinancial,
}: {
  terms: NonNullable<Contract['terms']>;
  showFinancial: boolean;
}) {
  return (
    <section aria-label="Histórico de condições">
      <h3 className="font-semibold">Histórico de condições</h3>
      <ul className="space-y-2">
        {terms.map((term) => (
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
                  (term.hourlyRateCents ?? term.excessHourlyRateCents) == null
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
  );
}
