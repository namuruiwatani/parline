import { createMonotoneSpline } from "./interpolation.js";
import type { CurvePoint } from "./tenors.js";

export interface ZeroCurveNode {
  readonly years: number;
  readonly parYieldPct: number;
  readonly discountFactor: number;
  readonly zeroSpotPct: number;
}

export interface ForwardNode {
  readonly startYear: number;
  readonly endYear: number;
  readonly label: string;
  readonly forwardRatePct: number;
}

export interface BootstrapResult {
  readonly zeroNodes: readonly ZeroCurveNode[];
  readonly oneYearForwards: readonly ForwardNode[];
  readonly forward5y5yPct: number | null;
}

/**
 * Bootstraps semiannual discount factors, zero-coupon spot yields,
 * and 1-year implied discrete forward rates from a Treasury par curve.
 */
export function bootstrapZeroAndForward(
  parPoints: readonly CurvePoint[],
  maxYears = 30
): BootstrapResult {
  if (parPoints.length < 2) {
    throw new RangeError("At least two par curve points are required to bootstrap.");
  }

  const spline = createMonotoneSpline(parPoints);
  const cappedMax = Math.min(maxYears, Math.floor(spline.maxX * 2) / 2);
  const steps = Math.round(cappedMax * 2);

  const zeroNodes: ZeroCurveNode[] = [];
  const dfByHalfYear = new Map<number, number>();
  let cumulativeDf = 0;

  for (let k = 1; k <= steps; k++) {
    const years = k * 0.5;
    const parPct = spline.evaluate(years);
    const cHalf = parPct / 100 / 2;

    const denominator = 1 + cHalf;
    const numerator = 1 - cHalf * cumulativeDf;
    if (denominator <= 0 || numerator <= 0) {
      throw new RangeError(`Non-positive discount factor encountered at ${years}Y.`);
    }

    const df = numerator / denominator;
    cumulativeDf += df;
    dfByHalfYear.set(years, df);

    const zeroSpotPct = 2 * (Math.pow(df, -1 / k) - 1) * 100;

    zeroNodes.push({
      years,
      parYieldPct: Number(parPct.toFixed(4)),
      discountFactor: Number(df.toFixed(6)),
      zeroSpotPct: Number(zeroSpotPct.toFixed(4))
    });
  }

  const oneYearForwards: ForwardNode[] = [];
  const wholeMax = Math.floor(cappedMax);

  for (let t = 0; t < wholeMax; t++) {
    const dfEnd = dfByHalfYear.get(t + 1);
    if (dfEnd === undefined) continue;

    const dfStart = t === 0 ? 1 : dfByHalfYear.get(t);
    if (dfStart === undefined || dfStart <= 0 || dfEnd <= 0) continue;

    const forwardRatePct = 2 * (Math.pow(dfStart / dfEnd, 0.5) - 1) * 100;
    oneYearForwards.push({
      startYear: t,
      endYear: t + 1,
      label: `${t}y1y`,
      forwardRatePct: Number(forwardRatePct.toFixed(4))
    });
  }

  let forward5y5yPct: number | null = null;
  const df5 = dfByHalfYear.get(5);
  const df10 = dfByHalfYear.get(10);
  if (df5 !== undefined && df10 !== undefined && df5 > 0 && df10 > 0) {
    forward5y5yPct = Number((2 * (Math.pow(df5 / df10, 1 / 10) - 1) * 100).toFixed(4));
  }

  return {
    zeroNodes,
    oneYearForwards,
    forward5y5yPct
  };
}
