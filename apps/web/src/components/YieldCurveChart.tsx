import { useMemo, useState } from "react";
import { formatBps, formatPct } from "../lib/format";
import type { CurvesResponse } from "../types/api";

interface YieldCurveChartProps {
  readonly data: CurvesResponse;
  readonly showZero: boolean;
  readonly showForward: boolean;
  readonly showNelsonSiegel: boolean;
  readonly showReal: boolean;
  readonly showCompare: boolean;
}

const WIDTH = 880;
const HEIGHT = 340;
const PAD = { top: 22, right: 24, bottom: 38, left: 52 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;

function mapX(years: number): number {
  // Hybrid square-root compression gives front-end bills (1M..2Y) readable room while spanning 30Y
  const ratio = Math.sqrt(Math.max(years, 0)) / Math.sqrt(30);
  return PAD.left + ratio * PLOT_W;
}

function buildPath(pts: ReadonlyArray<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  return pts
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
}

const AXIS_TICKS = [
  { label: "1M", years: 1 / 12 },
  { label: "6M", years: 0.5 },
  { label: "2Y", years: 2 },
  { label: "5Y", years: 5 },
  { label: "10Y", years: 10 },
  { label: "20Y", years: 20 },
  { label: "30Y", years: 30 }
] as const;

export function YieldCurveChart({
  data,
  showZero,
  showForward,
  showNelsonSiegel,
  showReal,
  showCompare
}: YieldCurveChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { minY, maxY, yTicks } = useMemo(() => {
    const vals: number[] = [];
    for (const p of data.parPoints) vals.push(p.ratePct);
    if (showReal) for (const p of data.realPoints) vals.push(p.ratePct);
    if (showZero) for (const n of data.zeroNodes) vals.push(n.zeroSpotPct);
    if (showForward) for (const f of data.oneYearForwards) vals.push(f.forwardRatePct);
    if (showNelsonSiegel && data.nelsonSiegel) {
      for (const p of data.nelsonSiegel.fittedPoints) vals.push(p.fittedPct);
    }
    if (showCompare && data.comparison) {
      for (const p of data.comparison.parPoints) vals.push(p.ratePct);
    }

    const rawMin = vals.length > 0 ? Math.min(...vals) : 0;
    const rawMax = vals.length > 0 ? Math.max(...vals) : 5;
    const span = Math.max(rawMax - rawMin, 0.5);
    const paddedMin = Math.floor((rawMin - span * 0.12) * 4) / 4;
    const paddedMax = Math.ceil((rawMax + span * 0.12) * 4) / 4;

    const step = paddedMax - paddedMin > 3 ? 0.5 : 0.25;
    const ticks: number[] = [];
    for (let y = paddedMin; y <= paddedMax + 1e-6; y += step) {
      ticks.push(Number(y.toFixed(2)));
    }
    return { minY: paddedMin, maxY: paddedMax, yTicks: ticks };
  }, [data, showZero, showForward, showNelsonSiegel, showReal, showCompare]);

  const mapY = (rate: number) => {
    const t = (rate - minY) / Math.max(maxY - minY, 0.01);
    return PAD.top + (1 - t) * PLOT_H;
  };

  const splinePath = useMemo(
    () =>
      buildPath(
        data.splineSamples.map((s) => ({
          x: mapX(s.years),
          y: mapY(s.ratePct)
        }))
      ),
    [data.splineSamples, minY, maxY]
  );

  const zeroPath = useMemo(
    () =>
      buildPath(
        data.zeroNodes.map((n) => ({
          x: mapX(n.years),
          y: mapY(n.zeroSpotPct)
        }))
      ),
    [data.zeroNodes, minY, maxY]
  );

  const forwardPath = useMemo(
    () =>
      buildPath(
        data.oneYearForwards.map((f) => ({
          x: mapX(f.endYear),
          y: mapY(f.forwardRatePct)
        }))
      ),
    [data.oneYearForwards, minY, maxY]
  );

  const nsPath = useMemo(() => {
    if (!data.nelsonSiegel) return "";
    return buildPath(
      data.nelsonSiegel.fittedPoints.map((p) => ({
        x: mapX(p.years),
        y: mapY(p.fittedPct)
      }))
    );
  }, [data.nelsonSiegel, minY, maxY]);

  const realPath = useMemo(
    () =>
      buildPath(
        data.realPoints.map((p) => ({
          x: mapX(p.years),
          y: mapY(p.ratePct)
        }))
      ),
    [data.realPoints, minY, maxY]
  );

  const comparePath = useMemo(() => {
    if (!data.comparison) return "";
    return buildPath(
      data.comparison.parPoints.map((p) => ({
        x: mapX(p.years),
        y: mapY(p.ratePct)
      }))
    );
  }, [data.comparison, minY, maxY]);

  const activePoint = hoveredIdx !== null ? (data.parPoints[hoveredIdx] ?? null) : null;
  const activeCompare = activePoint
    ? (data.comparison?.diffBpsByTenor.find((d) => d.tenor === activePoint.tenor) ?? null)
    : null;
  const activeReal = activePoint
    ? (data.realPoints.find((r) => r.tenor === activePoint.tenor) ?? null)
    : null;
  const activeZero = activePoint
    ? (data.zeroNodes.find((z) => Math.abs(z.years - activePoint.years) < 0.05) ?? null)
    : null;

  return (
    <div className="space-y-4">
      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`U.S. Treasury yield curve on ${data.effectiveDate}`}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((tick) => {
            const y = mapY(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={WIDTH - PAD.right}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                  strokeWidth={1}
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

          {/* Vertical maturity reference ticks */}
          {AXIS_TICKS.map((tick) => {
            const x = mapX(tick.years);
            return (
              <g key={tick.label}>
                <line
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={HEIGHT - PAD.bottom}
                  stroke="var(--border-hairline)"
                  strokeOpacity={0.55}
                />
                <text
                  x={x}
                  y={HEIGHT - 14}
                  textAnchor="middle"
                  className="font-mono-tabular fill-[var(--text-muted)] text-[10px]"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}

          {/* Optional overlay curves */}
          {showCompare && comparePath ? (
            <path
              d={comparePath}
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth={1.75}
              strokeDasharray="5 4"
            />
          ) : null}

          {showZero && zeroPath ? (
            <path
              d={zeroPath}
              fill="none"
              stroke="var(--accent-emerald)"
              strokeWidth={1.6}
              strokeOpacity={0.85}
            />
          ) : null}

          {showForward && forwardPath ? (
            <path d={forwardPath} fill="none" stroke="var(--accent-ochre)" strokeWidth={1.75} />
          ) : null}

          {showNelsonSiegel && nsPath ? (
            <path
              d={nsPath}
              fill="none"
              stroke="var(--accent-crimson)"
              strokeWidth={1.4}
              strokeDasharray="2 3"
            />
          ) : null}

          {showReal && realPath ? (
            <path d={realPath} fill="none" stroke="var(--accent-teal)" strokeWidth={2} />
          ) : null}

          {/* Primary Par Yield Curve (Monotone Spline + Observed Knots) */}
          <path d={splinePath} fill="none" stroke="var(--accent-cobalt)" strokeWidth={2.4} />

          {data.parPoints.map((point, idx) => {
            const cx = mapX(point.years);
            const cy = mapY(point.ratePct);
            const isHovered = hoveredIdx === idx;
            return (
              <g key={point.tenor}>
                {isHovered ? (
                  <line
                    x1={cx}
                    y1={PAD.top}
                    x2={cx}
                    y2={HEIGHT - PAD.bottom}
                    stroke="var(--text-secondary)"
                    strokeDasharray="2 2"
                  />
                ) : null}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5 : 3.2}
                  fill={isHovered ? "var(--bg-surface)" : "var(--accent-cobalt)"}
                  stroke="var(--accent-cobalt)"
                  strokeWidth={2}
                />
                {/* Invisible wider hit target for smooth hovering */}
                <rect
                  x={cx - 12}
                  y={PAD.top}
                  width={24}
                  height={PLOT_H}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              </g>
            );
          })}
        </svg>

        {activePoint ? (
          <div className="surface-card pointer-events-none absolute top-3 right-6 rounded-md px-3 py-2 text-xs shadow-sm">
            <div className="font-mono-tabular font-semibold">
              {activePoint.tenor} ({activePoint.years.toFixed(2)}y)
            </div>
            <div className="font-mono-tabular mt-1 space-y-0.5 text-[11px]">
              <div className="flex justify-between gap-4">
                <span className="text-[var(--accent-cobalt)]">Nominal Par</span>
                <span>{formatPct(activePoint.ratePct)}</span>
              </div>
              {activeZero ? (
                <div className="flex justify-between gap-4">
                  <span className="text-[var(--accent-emerald)]">Zero Spot</span>
                  <span>{formatPct(activeZero.zeroSpotPct)}</span>
                </div>
              ) : null}
              {activeReal ? (
                <div className="flex justify-between gap-4">
                  <span className="text-[var(--accent-teal)]">TIPS Real</span>
                  <span>{formatPct(activeReal.ratePct)}</span>
                </div>
              ) : null}
              {activeCompare ? (
                <div className="flex justify-between gap-4">
                  <span className="text-[var(--text-muted)]">
                    vs {data.comparison?.effectiveDate}
                  </span>
                  <span>{formatBps(activeCompare.diffBps, true)}</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Basis-point change bar strip when comparing two curve dates */}
      {showCompare && data.comparison && data.comparison.diffBpsByTenor.length > 0 ? (
        <div className="border-t border-[var(--border-hairline)] pt-3">
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>
              Tenor Shift: <strong className="font-mono-tabular">{data.effectiveDate}</strong> vs{" "}
              <strong className="font-mono-tabular">{data.comparison.effectiveDate}</strong>
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
              basis points (bps)
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14">
            {data.comparison.diffBpsByTenor.map((d) => {
              const positive = d.diffBps > 0;
              const negative = d.diffBps < 0;
              const tone = positive
                ? "text-[var(--accent-crimson)]"
                : negative
                  ? "text-[var(--accent-emerald)]"
                  : "text-[var(--text-muted)]";
              return (
                <div key={d.tenor} className="surface-subtle rounded px-1.5 py-1.5 text-center">
                  <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                    {d.tenor}
                  </div>
                  <div className={`font-mono-tabular mt-0.5 text-[11px] font-semibold ${tone}`}>
                    {d.diffBps > 0 ? `+${d.diffBps.toFixed(0)}` : d.diffBps.toFixed(0)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
