// Peças comuns dos cartões do Painel: cartão, linha de indicadores, prazo, vazio, cabeçalho de
// tabela e avaliação (issue 670).
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Inbox, Star, Timer } from 'lucide-react';
import { cn } from '../ds/utils';

/**
 * Plain, flat TiFlux-style card: white background, thin gray border, a bold
 * gray title, and an optional sub-tab row that supplies its own bottom rule.
 * No icon badges, subtitles or accent bars — the real product is far flatter
 * than a typical "modern SaaS" card.
 */
export interface TiFluxCardProps {
  title: string;
  tabs?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function slugify(title: string) {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function TiFluxCard({
  title,
  tabs,
  children,
  className,
  bodyClassName,
}: TiFluxCardProps) {
  return (
    <div
      className={cn('bg-surface rounded-xl border border-gray-200', className)}
      data-testid={`card-${slugify(title)}`}
    >
      <div
        className={cn('px-5 pt-4', !tabs && 'pb-3 border-b border-gray-100')}
      >
        <h2 className="text-[15px] font-bold text-gray-700">{title}</h2>
      </div>
      {tabs && <div className="px-5">{tabs}</div>}
      <div className={cn('p-5', bodyClassName)}>{children}</div>
    </div>
  );
}

/**
 * Label-over-icon+number groups. Only an item with `to` is a link (hover, pointer
 * and the DS focus ring); the rest are read-only and look it.
 */
export interface KpiItem {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  colorClass: string;
  /** When set, the whole item becomes a link to the matching filtered ticket list. */
  to?: string;
  /** Bigger number, and the full row on a phone. */
  emphasis?: boolean;
}

export const KPI_LAYOUT = {
  wrap: 'flex flex-wrap gap-x-10 gap-y-5',
  strip: 'grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4',
  quad: 'grid flex-1 grid-cols-4 gap-x-3',
};

export function KpiRow({
  items,
  layout = 'wrap',
}: {
  items: KpiItem[];
  layout?: keyof typeof KPI_LAYOUT;
}) {
  return (
    <div className={KPI_LAYOUT[layout]}>
      {items.map((item) => {
        const body = (
          <>
            <span className="text-[13px] text-gray-600 font-medium">
              {item.label}
            </span>
            <span
              className={cn(
                'flex items-center gap-1.5 font-bold leading-none tabular-nums',
                item.emphasis ? 'text-[28px]' : 'text-[19px]',
                item.colorClass,
              )}
            >
              {item.icon}
              {item.value}
            </span>
          </>
        );
        const span = item.emphasis && 'col-span-2 md:col-span-1';

        if (item.to) {
          return (
            <Link
              key={item.label}
              to={item.to}
              className={cn(
                'flex min-h-11 flex-col gap-1.5 rounded-md -m-1 p-1 transition-colors cursor-pointer hover:bg-gray-80 lg:min-h-0 ez-focus',
                span,
              )}
            >
              {body}
            </Link>
          );
        }

        return (
          <div key={item.label} className={cn('flex flex-col gap-1.5', span)}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export const ICON = 'w-[18px] h-[18px]';

/** One prazo row (Atendimento or Solução): name above the four cells on a phone, beside them from sm. */
export function DeadlineRow({
  name,
  data,
}: {
  name: string;
  data?: { total: number; today: number; tomorrow: number; later: number };
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6"
    >
      <h3 className="text-[13px] font-bold text-gray-700 sm:w-24 sm:shrink-0">
        {name}
      </h3>
      <KpiRow
        layout="quad"
        items={[
          {
            label: 'Todos',
            value: data?.total ?? 0,
            icon: <Timer className={ICON} />,
            colorClass: 'text-gray-500',
          },
          {
            label: 'Hoje',
            value: data?.today ?? 0,
            icon: <AlertTriangle className={ICON} />,
            colorClass: 'text-yellow-800',
          },
          {
            label: 'Amanhã',
            value: data?.tomorrow ?? 0,
            colorClass: 'text-gray-500',
          },
          {
            label: 'Depois',
            value: data?.later ?? 0,
            colorClass: 'text-gray-500',
          },
        ]}
      />
    </div>
  );
}

/** TiFlux's empty-state treatment: a faint envelope/inbox icon and "Não há dados". */
export function EmptyState({ label = 'Não há dados' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <Inbox className="w-9 h-9 mb-2 text-gray-400" strokeWidth={1.25} />
      <p className="text-[13px] text-gray-500 font-medium">{label}</p>
    </div>
  );
}

export function Th({
  children,
  numeric,
}: {
  children: ReactNode;
  numeric?: boolean;
}) {
  return (
    <th
      scope="col"
      className={cn(
        'py-3 px-4 font-bold text-gray-600',
        numeric && 'text-right',
      )}
    >
      {children}
    </th>
  );
}

export function RatingCard({
  title,
  rating,
  className,
}: {
  title: string;
  rating?: {
    avg: number | null;
    count: number;
    satisfactionRate: number | null;
  };
  className?: string;
}) {
  return (
    <TiFluxCard title={title} className={className}>
      {!rating || rating.count === 0 ? (
        <EmptyState />
      ) : (
        <div>
          <div className="flex items-baseline gap-2 mb-2">
            {rating.avg == null ? (
              <>
                <span
                  aria-hidden="true"
                  className="text-[30px] font-black text-gray-900 leading-none"
                >
                  —
                </span>
                <span className="sr-only">Sem nota</span>
              </>
            ) : (
              <span className="text-[30px] font-black text-gray-900 leading-none">
                {rating.avg.toFixed(1)}
              </span>
            )}
            <span className="text-yellow-700 text-sm">
              <Star
                aria-hidden="true"
                className="w-4 h-4 inline fill-yellow-600"
              />
            </span>
          </div>
          <p className="text-[12px] text-gray-500">
            {rating.count} avaliações · {rating.satisfactionRate ?? 0}%
            satisfeitos
          </p>
        </div>
      )}
    </TiFluxCard>
  );
}
