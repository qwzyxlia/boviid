import type { TrendPoint } from "@/lib/queries";
import { formatNumber } from "@/lib/format";

// ---------------------------------------------------------------------------
// Графики нарисованы обычным SVG: для MVP это быстрее и надёжнее, чем тащить
// библиотеку графиков, а выглядит так же аккуратно.
// ---------------------------------------------------------------------------

export function MilkTrendChart({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) {
    return <p className="px-6 py-10 text-sm text-muted">Недостаточно данных для графика.</p>;
  }

  const width = 640;
  const height = 190;
  const padding = { top: 16, right: 12, bottom: 26, left: 34 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const values = points.map((point) => point.avgMilk);
  const max = Math.max(...values) * 1.12;
  const min = Math.max(0, Math.min(...values) * 0.75);
  const span = Math.max(1, max - min);

  const x = (index: number) =>
    padding.left + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const y = (value: number) => padding.top + innerH - ((value - min) / span) * innerH;

  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(point.avgMilk)}`).join(" ");
  const area = `${line} L${x(points.length - 1)},${padding.top + innerH} L${x(0)},${padding.top + innerH} Z`;

  const gridValues = [0, 0.5, 1].map((ratio) => min + span * ratio);
  const last = points[points.length - 1];

  return (
    <div className="px-2 pb-2 pt-1">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[210px] w-full" role="img" aria-label="Средний удой по месяцам">
        <defs>
          <linearGradient id="milk-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#62B37A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#62B37A" stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridValues.map((value) => (
          <g key={value}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(value)}
              y2={y(value)}
              stroke="#E2E8DE"
              strokeDasharray="3 4"
            />
            <text x={padding.left - 8} y={y(value) + 3.5} textAnchor="end" className="fill-[#68756B] text-[10px]">
              {formatNumber(value, 0)}
            </text>
          </g>
        ))}

        <path d={area} fill="url(#milk-area)" />
        <path d={line} fill="none" stroke="#1F7A47" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />

        {points.map((point, index) => (
          <g key={point.key}>
            <circle cx={x(index)} cy={y(point.avgMilk)} r={index === points.length - 1 ? 4.5 : 2.8} fill="#fff" stroke="#1F7A47" strokeWidth="2" />
            {index === points.length - 1 && (
              <text x={x(index) - 6} y={y(point.avgMilk) - 10} textAnchor="end" className="fill-[#144E31] text-[11px] font-semibold">
                {formatNumber(point.avgMilk, 1)} кг
              </text>
            )}
            {(index % 2 === 0 || index === points.length - 1) && (
              <text x={x(index)} y={height - 6} textAnchor="middle" className="fill-[#68756B] text-[10px]">
                {point.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p className="px-4 pb-1 text-[11px] text-muted">
        Последний месяц: {last.label} · {formatNumber(last.avgMilk, 1)} кг/гол./сутки · {formatNumber(last.count)} замеров
      </p>
    </div>
  );
}

const DONUT_COLORS = {
  pregnant: "#35945A",
  open: "#B94A3F",
  unknown: "#D9E0D4",
};

export function PregnancyDonut({
  pregnant,
  open,
  unknown,
  total,
}: {
  pregnant: number;
  open: number;
  unknown: number;
  total: number;
}) {
  const size = 148;
  const stroke = 18;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, total);

  const segments = [
    { key: "pregnant" as const, value: pregnant, color: DONUT_COLORS.pregnant },
    { key: "open" as const, value: open, color: DONUT_COLORS.open },
    { key: "unknown" as const, value: unknown, color: DONUT_COLORS.unknown },
  ];

  let offset = 0;
  const share = Math.round((pregnant / safeTotal) * 100);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative shrink-0">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Стельность">
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {segments.map((segment) => {
              const length = (segment.value / safeTotal) * circumference;
              const circle = (
                <circle
                  key={segment.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${Math.max(0, length - 2)} ${circumference}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
              offset += length;
              return circle;
            })}
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tracking-[-0.03em] text-ink">{share}%</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">стельных</span>
        </div>
      </div>

      <dl className="w-full space-y-2.5">
        {[
          { label: "Стельные", value: pregnant, color: DONUT_COLORS.pregnant },
          { label: "Яловые", value: open, color: DONUT_COLORS.open },
          { label: "Нет данных УЗИ", value: unknown, color: DONUT_COLORS.unknown },
        ].map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
            <dt className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />
              {row.label}
            </dt>
            <dd className="font-semibold text-ink">
              {formatNumber(row.value)}
              <span className="ml-1.5 text-[11px] font-normal text-muted">
                {Math.round((row.value / safeTotal) * 100)}%
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function GroupBars({
  groups,
}: {
  groups: Array<{ name: string; count: number; share: number; category: string }>;
}) {
  const max = Math.max(1, ...groups.map((group) => group.count));
  return (
    <ul className="space-y-3">
      {groups.map((group) => (
        <li key={group.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-[13px] text-ink">{group.name}</span>
            <span className="shrink-0 text-[11px] text-muted">
              <span className="font-semibold text-ink">{formatNumber(group.count)}</span> · {Math.round(group.share)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-brand-400"
              style={{ width: `${(group.count / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
