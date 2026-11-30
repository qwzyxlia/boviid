import { formatNumber } from "@/lib/format";

/**
 * Столбики надоя по последним контрольным дойкам. Точки с высоким SCC
 * (мастит) подсвечиваются красным — это единственный «клинический» сигнал,
 * который зоотехник и ветврач видят одинаково.
 */
export function MilkHistoryChart({
  points,
}: {
  points: Array<{ date: Date; label: string; milk: number; scc: number | null }>;
}) {
  const width = 560;
  const height = 150;
  const padding = { top: 18, right: 8, bottom: 24, left: 30 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const max = Math.max(1, ...points.map((point) => point.milk)) * 1.1;
  const slot = innerW / Math.max(1, points.length);
  const barWidth = Math.min(26, slot * 0.58);

  return (
    <div className="px-3 pt-1">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[170px] w-full" role="img" aria-label="История надоя">
        {[0, 0.5, 1].map((ratio) => {
          const y = padding.top + innerH - innerH * ratio;
          return (
            <g key={ratio}>
              <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#E2E8DE" strokeDasharray="3 4" />
              <text x={padding.left - 6} y={y + 3.5} textAnchor="end" className="fill-[#68756B] text-[9px]">
                {formatNumber(max * ratio, 0)}
              </text>
            </g>
          );
        })}

        {points.map((point, index) => {
          const barHeight = (point.milk / max) * innerH;
          const x = padding.left + slot * index + (slot - barWidth) / 2;
          const highScc = point.scc !== null && point.scc > 400;
          return (
            <g key={String(point.date)}>
              <rect
                x={x}
                y={padding.top + innerH - barHeight}
                width={barWidth}
                height={Math.max(1, barHeight)}
                rx={3}
                fill={highScc ? "#B94A3F" : "#97D0A4"}
              />
              <text
                x={x + barWidth / 2}
                y={padding.top + innerH - barHeight - 5}
                textAnchor="middle"
                className="fill-[#144E31] text-[9px] font-semibold"
              >
                {formatNumber(point.milk, 1)}
              </text>
              <text x={x + barWidth / 2} y={height - 7} textAnchor="middle" className="fill-[#68756B] text-[8.5px]">
                {String(point.date.getUTCMonth() + 1).padStart(2, "0")}.{String(point.date.getUTCFullYear()).slice(2)}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="px-3 pb-1 text-[10px] text-muted">
        Красным — замеры с SCC &gt; 400 тыс./мл. Масштаб: кг на голову в сутки.
      </p>
    </div>
  );
}
