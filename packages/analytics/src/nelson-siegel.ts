import type { CurvePoint } from "./tenors.js";

export interface NelsonSiegelFit {
  readonly beta0: number;
  readonly beta1: number;
  readonly beta2: number;
  readonly lambda: number;
  readonly rmseBps: number;
  readonly fittedPoints: ReadonlyArray<{
    readonly tenor: string;
    readonly years: number;
    readonly observedPct: number;
    readonly fittedPct: number;
    readonly residualBps: number;
  }>;
}

export function evaluateNelsonSiegel(
  tau: number,
  beta0: number,
  beta1: number,
  beta2: number,
  lambda: number
): number {
  const x = Math.max(tau, 1e-6) / lambda;
  const expNegX = Math.exp(-x);
  const l1 = (1 - expNegX) / x;
  const l2 = l1 - expNegX;
  return beta0 + beta1 * l1 + beta2 * l2;
}

function solve3x3(A: number[][], b: number[]): [number, number, number] {
  const m = [
    [A[0]![0]!, A[0]![1]!, A[0]![2]!, b[0]!],
    [A[1]![0]!, A[1]![1]!, A[1]![2]!, b[1]!],
    [A[2]![0]!, A[2]![1]!, A[2]![2]!, b[2]!]
  ];

  for (let col = 0; col < 3; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(m[col]![col]!);
    for (let r = col + 1; r < 3; r++) {
      const candidate = Math.abs(m[r]![col]!);
      if (candidate > maxVal) {
        maxVal = candidate;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = m[col]!;
      m[col] = m[pivotRow]!;
      m[pivotRow] = tmp;
    }

    const pivot = m[col]![col]!;
    if (Math.abs(pivot) < 1e-14) {
      throw new Error("Singular normal matrix in Nelson-Siegel OLS step.");
    }

    for (let r = col + 1; r < 3; r++) {
      const factor = m[r]![col]! / pivot;
      for (let c = col; c < 4; c++) {
        m[r]![c] = m[r]![c]! - factor * m[col]![c]!;
      }
    }
  }

  const x2 = m[2]![3]! / m[2]![2]!;
  const x1 = (m[1]![3]! - m[1]![2]! * x2) / m[1]![1]!;
  const x0 = (m[0]![3]! - m[0]![1]! * x1 - m[0]![2]! * x2) / m[0]![0]!;
  return [x0, x1, x2];
}

function fitBetasForLambda(points: readonly CurvePoint[], lambda: number) {
  const ata = [
    [1e-10, 0, 0],
    [0, 1e-10, 0],
    [0, 0, 1e-10]
  ];
  const aty = [0, 0, 0];

  const rows = points.map((p) => {
    const x = Math.max(p.years, 1e-6) / lambda;
    const expNegX = Math.exp(-x);
    const l1 = (1 - expNegX) / x;
    const l2 = l1 - expNegX;
    return [1, l1, l2, p.ratePct] as const;
  });

  for (const [f0, f1, f2, y] of rows) {
    const f = [f0, f1, f2];
    for (let i = 0; i < 3; i++) {
      aty[i] = aty[i]! + f[i]! * y;
      for (let j = 0; j < 3; j++) {
        ata[i]![j] = ata[i]![j]! + f[i]! * f[j]!;
      }
    }
  }

  const [beta0, beta1, beta2] = solve3x3(ata, aty);

  let sse = 0;
  for (const [f0, f1, f2, y] of rows) {
    const pred = beta0 * f0 + beta1 * f1 + beta2 * f2;
    const diff = y - pred;
    sse += diff * diff;
  }
  const rmsePct = Math.sqrt(sse / points.length);

  return { beta0, beta1, beta2, rmsePct };
}

/**
 * Fits a 4-parameter Nelson-Siegel curve by profiling out (beta0, beta1, beta2)
 * via closed-form OLS and refining lambda with grid + golden-section search.
 */
export function fitNelsonSiegel(points: readonly CurvePoint[]): NelsonSiegelFit {
  if (points.length < 4) {
    throw new RangeError("At least four curve points are required to fit Nelson-Siegel.");
  }

  let bestLambda = 1.5;
  let bestFit = fitBetasForLambda(points, bestLambda);

  const gridSteps = 60;
  const minLog = Math.log(0.2);
  const maxLog = Math.log(10.0);

  for (let i = 0; i <= gridSteps; i++) {
    const lambda = Math.exp(minLog + ((maxLog - minLog) * i) / gridSteps);
    const candidate = fitBetasForLambda(points, lambda);
    if (candidate.rmsePct < bestFit.rmsePct) {
      bestLambda = lambda;
      bestFit = candidate;
    }
  }

  // Golden-section search around best grid point
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = Math.max(0.15, bestLambda * 0.7);
  let b = Math.min(12.0, bestLambda * 1.4);
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = fitBetasForLambda(points, c).rmsePct;
  let fd = fitBetasForLambda(points, d).rmsePct;

  for (let iter = 0; iter < 30; iter++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = fitBetasForLambda(points, c).rmsePct;
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = fitBetasForLambda(points, d).rmsePct;
    }
  }

  const finalLambda = (a + b) / 2;
  const finalFit = fitBetasForLambda(points, finalLambda);
  if (finalFit.rmsePct < bestFit.rmsePct) {
    bestLambda = finalLambda;
    bestFit = finalFit;
  }

  const fittedPoints = points.map((p) => {
    const fittedPct = evaluateNelsonSiegel(
      p.years,
      bestFit.beta0,
      bestFit.beta1,
      bestFit.beta2,
      bestLambda
    );
    const residualBps = (p.ratePct - fittedPct) * 100;
    return {
      tenor: p.tenor,
      years: p.years,
      observedPct: Number(p.ratePct.toFixed(4)),
      fittedPct: Number(fittedPct.toFixed(4)),
      residualBps: Number(residualBps.toFixed(2))
    };
  });

  return {
    beta0: Number(bestFit.beta0.toFixed(4)),
    beta1: Number(bestFit.beta1.toFixed(4)),
    beta2: Number(bestFit.beta2.toFixed(4)),
    lambda: Number(bestLambda.toFixed(4)),
    rmseBps: Number((bestFit.rmsePct * 100).toFixed(2)),
    fittedPoints
  };
}
