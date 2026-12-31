import { EzProgressBar } from '../ds';
import { formatWorklogMinutes as duration } from './ticketWorklogsFormat';

export type EffortSummary = {
  minutes: number | null;
  consumedMinutes: number;
  pendingMinutes: number;
};

export function TicketEffort({ effort }: { effort: EffortSummary | null }) {
  if (!effort) return <span>Estimativa indisponível</span>;
  const { minutes, consumedMinutes, pendingMinutes } = effort;
  if (!minutes) return <span>Sem estimativa</span>;
  const left = minutes - consumedMinutes;
  const percent = ((100 * Math.max(0, left)) / minutes).toLocaleString(
    'pt-BR',
    { maximumFractionDigits: 1 },
  );
  return (
    <div className="mt-0.5 grid gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span>
          Horas · {duration(consumedMinutes)} de {duration(minutes)}
        </span>
        <span className="font-medium text-gray-700">
          {left > 0
            ? duration(left) + ' · ' + percent + '% restantes'
            : 'Saldo 0h · 0%'}
        </span>
      </div>
      <EzProgressBar
        aria-label="Horas consumidas da estimativa"
        value={(100 * consumedMinutes) / minutes}
        aria-valuetext={duration(consumedMinutes) + ' de ' + duration(minutes)}
        sizeClass="h-1.5"
        colorClass={
          left < 0
            ? 'bg-red-600'
            : left === 0
              ? 'bg-yellow-500'
              : 'bg-petroleum-600'
        }
      />
      {left <= 0 && (
        <span className="font-medium text-red-700">
          {left === 0
            ? 'Estimativa esgotada'
            : duration(-left) + ' além da estimativa'}
        </span>
      )}
      {pendingMinutes > 0 && (
        <span>Inclui {duration(pendingMinutes)} pendente</span>
      )}
    </div>
  );
}
