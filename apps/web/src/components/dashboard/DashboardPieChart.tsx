// Pizza de tickets em andamento, com a legenda (issue 670).
import { cn } from '../ds/utils';
import { EmptyState } from './DashboardCards';
import { formatPercent } from './dashboardCommon';

/**
 * Pie slices use only DS tokens with no semantic role (red and yellow carry
 * "critical"/"attention" elsewhere on this screen). `text` is the number and
 * letter color that reaches 4.5:1 on that slice; "Outros" is always the last one.
 */
const PIE_COLORS = [
  {
    bg: 'bg-brand-600',
    fill: 'fill-brand-600',
    text: 'text-white',
    textFill: 'fill-white',
  },
  {
    bg: 'bg-petroleum-500',
    fill: 'fill-petroleum-500',
    text: 'text-white',
    textFill: 'fill-white',
  },
  {
    bg: 'bg-green-500',
    fill: 'fill-green-500',
    text: 'text-chart-ink',
    textFill: 'fill-gray-900',
  },
  {
    bg: 'bg-brand-300',
    fill: 'fill-brand-300',
    text: 'text-chart-ink',
    textFill: 'fill-gray-900',
  },
  {
    bg: 'bg-petroleum-300',
    fill: 'fill-petroleum-300',
    text: 'text-chart-ink',
    textFill: 'fill-gray-900',
  },
  {
    bg: 'bg-petroleum-700',
    fill: 'fill-petroleum-700',
    text: 'text-white',
    textFill: 'fill-white',
  },
];
const OTHERS_COLOR = {
  bg: 'bg-gray-300',
  fill: 'fill-gray-300',
  text: 'text-chart-ink',
  textFill: 'fill-gray-900',
};
const MAX_PIE_SLICES = 6;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function pieSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x} ${end.y} Z`;
}

/** The biggest MAX_PIE_SLICES entries, with the rest summed into "Outros". */
function groupSlices(data: { name: string; count: number }[]) {
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const top = sorted
    .slice(0, MAX_PIE_SLICES)
    .map((item, index) => ({ ...item, color: PIE_COLORS[index] }));
  const rest = sorted.slice(MAX_PIE_SLICES);
  if (rest.length === 0) return top;
  return [
    ...top,
    {
      name: 'Outros',
      count: rest.reduce((sum, item) => sum + item.count, 0),
      color: OTHERS_COLOR,
    },
  ];
}

/** A real (non-donut) pie chart with a full avatar-style legend: count and percent written out, never clipped. */
export function TicketsPieChart({
  data,
}: {
  data: { name: string; count: number }[];
}) {
  const total = data.reduce((acc, d) => acc + d.count, 0);

  if (data.length === 0) {
    return <EmptyState label="Nenhum ticket em andamento encontrado." />;
  }

  let cumulativeAngle = 0;
  const slices = groupSlices(data).map((item) => {
    const percent = total > 0 ? item.count / total : 0;
    const startAngle = cumulativeAngle;
    cumulativeAngle += percent * 360;
    return { ...item, startAngle, endAngle: cumulativeAngle, percent };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-8">
      {/* Scales with the card instead of a fixed 208px box: full width while
          stacked on mobile, up to ~45% of the row (capped so it doesn't
          dwarf the legend) once there's room beside it. */}
      <div className="w-full sm:w-2/5 sm:max-w-sm aspect-square shrink-0">
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full"
          role="img"
          aria-label={`Tickets em andamento por categoria: ${slices.map((s) => `${s.name} ${s.count} (${formatPercent(s.percent)})`).join(', ')}`}
        >
          {slices.length === 1 ? (
            <circle cx="50" cy="50" r="46" className={slices[0].color.fill} />
          ) : (
            slices.map((s) => (
              <path
                key={s.name}
                d={pieSlicePath(50, 50, 46, s.startAngle, s.endAngle)}
                className={cn(s.color.fill, 'stroke-white')}
                strokeWidth="0.75"
              />
            ))
          )}
          {slices.map((s) => {
            if (s.percent < 0.04) return null;
            const pos = polarToCartesian(
              50,
              50,
              28,
              (s.startAngle + s.endAngle) / 2,
            );
            return (
              <text
                key={`label-${s.name}`}
                x={pos.x}
                y={pos.y}
                fontSize="7"
                fontWeight="700"
                className={s.color.textFill}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {s.count}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col divide-y divide-gray-100 w-full sm:flex-1">
        {slices.map((s, index) => (
          <div key={s.name} className="flex items-center gap-3 py-2.5">
            {/* Position, not the initial: two names with the same letter stay apart. */}
            <span
              className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold tabular-nums shrink-0',
                s.color.bg,
                s.color.text,
              )}
            >
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-gray-900 break-words">
                {s.name}
              </p>
              <p className="text-[12px] text-gray-500 tabular-nums">{`Tickets ${s.count} · ${formatPercent(s.percent)}`}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
