import type { FundingResponse } from "../types/api";

interface FundingCorridorChartProps {
  readonly rateHistory: FundingResponse["rateHistory"];
}

const W = 880;
const H = 260;
const PAD = { top: 20, right: 24, bottom: 32, left: 52 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;

export function FundingCorridorChart({ rateHistory }: FundingCorridorChartProps) {
  const rows = rateHistory.filter((r) => r.sofrPct !== null || r.effrPct !== null);
  if (rows.length < 2) {
    return (
      <div className="surface-subtle rounded-lg p-6 text-center text-sm text-[var(--text-muted)]">
        Insufficient NY Fed reference rate observations for corridor chart.
      </div>
    );
  }

  const values: number[] = [];
  for (const r of rows) {
    if (r.sofrPct !== null) values.push(r.sofrPct);
    if (r.sofrP1 !== null) values.push(r.sofrP1);
    if (r.sofrP99 !== null) values.push(r.sofrP99);
    if (r.effrPct !== null) values.push(r.effrPct);
  }

  const minY = Math.floor((Math.min(...values) - 0.05) * 20) / 20;
  const maxY = Math.ceil((Math.max(...values) + 0.05) * 20) / 20;

  const mapX = (i: number) => PAD.left + (i / Math.max(rows.length - 1, 1)) * PW;
  const mapY = (v: number) => PAD.top + (1 - (v - minY) / Math.max(maxY - minY, 0.05)) * PH;

  // Build shaded 1st-99th percentile polygon
  const upperBand: string[] = [];
  const lowerBand: string[] = [];
  rows.forEach((r, i) => {
    if (r.sofrP99 !== null && r.sofrP1 !== null) {
      const x = mapX(i).toFixed(1);
      upperBand.push(`${x},${mapY(r.sofrP99).toFixed(1)}`);
      lowerBand.unshift(`${x},${mapY(r.sofrP1).toFixed(1)}`);
    }
  });
  const bandPolygon = upperBand.length >= 2 ? [...upperBand, ...lowerBand].join(" ") : "";

  const sofrPath = rows
    .map((r, idx) =>
      r.sofrPct !== null
        ? `${idx === 0 ? "M" : "L"}${mapX(idx).toFixed(1)},${mapY(r.sofrPct).toFixed(1)}`
        : ""
    )
    .filter(Boolean)
    .join(" ");

  const effrPath = rows
    .map((r, idx) =>
      r.effrPct !== null
        ? `${idx === 0 ? "M" : "L"}${mapX(idx).toFixed(1)},${mapY(r.effrPct).toFixed(1)}`
        : ""
    )
    .filter(Boolean)
    .join(" ");

  const yTicks = [minY, (minY + maxY) / 2, maxY].map((v) => Number(v.toFixed(2)));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label="SOFR percentile dispersion band and EFFR"
    >
      {yTicks.map((tick) => {
        const y = mapY(tick);
        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={W - PAD.right}
              y2={y}
              stroke="var(--border-hairline)"
              strokeDasharray="3 3"
            />
            <text
              x={PAD.left - 8}
              y={y + 4}
              textAnchor="end"
              className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
            >
              {tick.toFixed(2)}%
            </text>
          </g>
        );
      })}

      {bandPolygon ? (
        <polygon points={bandPolygon} fill="var(--accent-cobalt)" fillOpacity={0.14} />
      ) : null}

      <path
        d={effrPath}
        fill="none"
        stroke="var(--accent-ochre)"
        strokeWidth={1.8}
        strokeDasharray="4 3"
      />
      <path d={sofrPath} fill="none" stroke="var(--accent-cobalt)" strokeWidth={2.2} />

      <text
        x={PAD.left}
        y={H - 10}
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {rows[0]!.effectiveDate}
      </text>
      <text
        x={PAD.left + PW / 2}
        y={H - 10}
        textAnchor="middle"
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {rows[Math.floor(rows.length / 2)]!.effectiveDate}
      </text>
      <text
        x={W - PAD.right}
        y={H - 10}
        textAnchor="end"
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {rows[rows.length - 1]!.effectiveDate}
      </text>
    </svg>
  );
}
