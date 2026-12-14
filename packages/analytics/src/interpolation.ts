import type { CurvePoint } from "./tenors.js";

export interface MonotoneSpline {
  readonly minX: number;
  readonly maxX: number;
  evaluate(x: number): number;
}

/**
 * Fritsch-Carlson monotone piecewise cubic Hermite interpolator (PCHIP).
 * Prevents Runge-style oscillations on closely spaced front-end Treasury bills.
 */
export function createMonotoneSpline(rawPoints: readonly CurvePoint[]): MonotoneSpline {
  if (rawPoints.length < 2) {
    throw new RangeError("At least two curve points are required for interpolation.");
  }

  const points = [...rawPoints].sort((a, b) => a.years - b.years);
  const n = points.length;

  for (let i = 1; i < n; i++) {
    if (points[i]!.years <= points[i - 1]!.years) {
      throw new RangeError("Curve points must have strictly increasing maturities.");
    }
  }

  const xs = points.map((p) => p.years);
  const ys = points.map((p) => p.ratePct);
  const h: number[] = [];
  const deltas: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1]! - xs[i]!;
    const dy = ys[i + 1]! - ys[i]!;
    h.push(dx);
    deltas.push(dy / dx);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = deltas[0]!;
  tangents[n - 1] = deltas[n - 2]!;

  for (let i = 1; i < n - 1; i++) {
    const dPrev = deltas[i - 1]!;
    const dNext = deltas[i]!;
    if (dPrev === 0 || dNext === 0 || Math.sign(dPrev) !== Math.sign(dNext)) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * h[i]! + h[i - 1]!;
      const w2 = h[i]! + 2 * h[i - 1]!;
      tangents[i] = (w1 + w2) / (w1 / dPrev + w2 / dNext);
    }
  }

  // Enforce Fritsch-Carlson monotonicity bounds on each interval.
  for (let i = 0; i < n - 1; i++) {
    const d = deltas[i]!;
    if (d === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const alpha = tangents[i]! / d;
    const beta = tangents[i + 1]! / d;
    const sq = alpha * alpha + beta * beta;
    if (sq > 9) {
      const tau = 3 / Math.sqrt(sq);
      tangents[i] = tau * alpha * d;
      tangents[i + 1] = tau * beta * d;
    }
  }

  const minX = xs[0]!;
  const maxX = xs[n - 1]!;

  return {
    minX,
    maxX,
    evaluate(x: number): number {
      if (!Number.isFinite(x)) {
        throw new RangeError("Maturity x must be finite.");
      }
      if (x <= minX) return ys[0]!;
      if (x >= maxX) return ys[n - 1]!;

      let low = 0;
      let high = n - 2;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (x < xs[mid]!) {
          high = mid - 1;
        } else if (x > xs[mid + 1]!) {
          low = mid + 1;
        } else {
          low = mid;
          break;
        }
      }

      const i = Math.min(Math.max(low, 0), n - 2);
      const dx = h[i]!;
      const t = (x - xs[i]!) / dx;
      const t2 = t * t;
      const t3 = t2 * t;

      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;

      return (
        h00 * ys[i]! + h10 * dx * tangents[i]! + h01 * ys[i + 1]! + h11 * dx * tangents[i + 1]!
      );
    }
  };
}

export function sampleSpline(
  points: readonly CurvePoint[],
  maturitiesYears: readonly number[]
): Array<{ years: number; ratePct: number }> {
  const spline = createMonotoneSpline(points);
  return maturitiesYears.map((years) => ({
    years,
    ratePct: Number(spline.evaluate(years).toFixed(4))
  }));
}
