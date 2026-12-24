import { useState } from 'react';
import type { BillingItem } from '../../hooks/useReports';
import { EzModal } from '../ds';
import { contractMoney } from '../contracts/contractLabels';
import { formatHours } from './ReportsSortableTable';

import { pendingCount } from './financialReports';
export function BillingDetails({ item }: { item: BillingItem }) {
  const [open, setOpen] = useState(false);
  const fees = item.monthlyFeeCents ?? 0;
  const pending = pendingCount(item);
  if (!item.entries?.length) return null;
  return (
    <div className="mt-1 text-[13px] font-normal">
      {item.quarterlyBilling && (
        <span className="block text-gray-600">Cobrança trimestral</span>
      )}
      {!!pending && (
        <span className="block font-medium text-amber-800">
          {pending === 1 ? '1 item pendente' : pending + ' itens pendentes'}
        </span>
      )}
      <button
        type="button"
        aria-label={'Ver composição de ' + item.organizationName}
        className="ez-touch-target ez-focus cursor-pointer rounded-control text-brand-700 hover:underline"
        onClick={() => setOpen(true)}
      >
        Ver composição
      </button>
      {open && (
        <EzModal
          isOpen
          onClose={() => setOpen(false)}
          maxWidth="2xl"
          title="Composição do faturamento"
        >
          <div className="space-y-4 text-sm [overflow-wrap:anywhere]">
            <h3 className="font-semibold">{item.organizationName}</h3>
            <dl className="grid grid-cols-[1fr_auto] gap-2 tabular-nums">
              <dt>Mensalidades</dt>
              <dd className="text-right">{contractMoney(fees / 100)}</dd>
              <dt>Apontamentos</dt>
              <dd className="text-right">
                {contractMoney((item.totalValueCents - fees) / 100)}
              </dd>
              <dt className="font-semibold">
                {pending ? 'Subtotal conhecido' : 'Total previsto'}
              </dt>
              <dd className="font-semibold text-right">
                {contractMoney(item.totalValueCents / 100)}
              </dd>
            </dl>
            {!!pending && (
              <p className="text-amber-800">
                Itens pendentes estão fora do subtotal até a definição do valor
                ou da competência.
              </p>
            )}
            <ul className="divide-y divide-gray-200">
              {item.entries.map((entry, index) => (
                <li
                  className="flex flex-wrap justify-between gap-2 py-3"
                  key={index}
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {entry.period} · {entry.contract}
                    </p>
                    <p className="text-gray-600">
                      {[
                        entry.kind,
                        entry.source,
                        entry.source && formatHours(entry.minutes),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className="font-medium tabular-nums">
                    {entry.amountCents == null
                      ? 'Pendente'
                      : contractMoney(entry.amountCents / 100)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </EzModal>
      )}
    </div>
  );
}
