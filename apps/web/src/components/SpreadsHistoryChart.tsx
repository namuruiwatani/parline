import type { CurveHistoryPoint } from "../types/api";

interface SpreadsHistoryChartProps {
  readonly series: readonly CurveHistoryPoint[];
}

const W = 880;
const H = 250;
const PAD = { top: 18, right: 24, bottom: 32, left: 52 };
const PW = W - PAD.left - PAD.right;
const PH = H - PAD.top - PAD.bottom;

export function SpreadsHistoryChart({ series }: SpreadsHistoryChartProps) {
  const validSpreads = series.filter((s) => s.spread2s10sBps !== null || s.spread3m10yBps !== null);

  if (validSpreads.length < 2) {
    return (
      <div className="surface-subtle rounded-lg p-6 text-center text-sm text-[var(--text-muted)]">
        Insufficient historical observations for spread time series.
      </div>
    );
  }

  const allVals: number[] = [0];
  for (const row of validSpreads) {
    if (row.spread2s10sBps !== null) allVals.push(row.spread2s10sBps);
    if (row.spread3m10yBps !== null) allVals.push(row.spread3m10yBps);
  }
  const minVal = Math.floor(Math.min(...allVals) / 10) * 10 - 10;
  const maxVal = Math.ceil(Math.max(...allVals) / 10) * 10 + 10;

  const mapX = (i: number) => PAD.left + (i / Math.max(validSpreads.length - 1, 1)) * PW;
  const mapY = (v: number) => PAD.top + (1 - (v - minVal) / Math.max(maxVal - minVal, 1)) * PH;

  const zeroY = mapY(0);

  const path2s10s = validSpreads
    .map((p, idx) =>
      p.spread2s10sBps !== null
        ? `${idx === 0 ? "M" : "L"}${mapX(idx).toFixed(1)},${mapY(p.spread2s10sBps).toFixed(1)}`
        : ""
    )
    .filter(Boolean)
    .join(" ");

  const path3m10y = validSpreads
    .map((p, idx) =>
      p.spread3m10yBps !== null
        ? `${idx === 0 ? "M" : "L"}${mapX(idx).toFixed(1)},${mapY(p.spread3m10yBps).toFixed(1)}`
        : ""
    )
    .filter(Boolean)
    .join(" ");

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), 0, maxVal].filter(
    (v, idx, arr) => arr.indexOf(v) === idx
  );

  const firstDate = validSpreads[0]!.effectiveDate;
  const midDate = validSpreads[Math.floor(validSpreads.length / 2)]!.effectiveDate;
  const lastDate = validSpreads[validSpreads.length - 1]!.effectiveDate;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label="Historical Treasury spreads"
    >
      {/* Inversion shading below 0 bps */}
      {zeroY < PAD.top + PH ? (
        <rect
          x={PAD.left}
          y={Math.max(zeroY, PAD.top)}
          width={PW}
          height={Math.max(PAD.top + PH - Math.max(zeroY, PAD.top), 0)}
          fill="var(--accent-crimson)"
          fillOpacity={0.07}
        />
      ) : null}

      {yTicks.map((tick) => {
        const y = mapY(tick);
        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={W - PAD.right}
              y2={y}
              stroke={tick === 0 ? "var(--text-secondary)" : "var(--border-hairline)"}
              strokeDasharray={tick === 0 ? undefined : "3 3"}
              strokeWidth={tick === 0 ? 1.2 : 1}
            />
            <text
              x={PAD.left - 8}
              y={y + 4}
              textAnchor="end"
              className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
            >
              {tick}
            </text>
          </g>
        );
      })}

      <path d={path2s10s} fill="none" stroke="var(--accent-cobalt)" strokeWidth={2.2} />
      <path d={path3m10y} fill="none" stroke="var(--accent-ochre)" strokeWidth={1.8} />

      <text
        x={PAD.left}
        y={H - 10}
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {firstDate}
      </text>
      <text
        x={PAD.left + PW / 2}
        y={H - 10}
        textAnchor="middle"
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {midDate}
      </text>
      <text
        x={W - PAD.right}
        y={H - 10}
        textAnchor="end"
        className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
      >
        {lastDate}
      </text>
    </svg>
  );
}
