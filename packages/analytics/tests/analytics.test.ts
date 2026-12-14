import { describe, expect, it } from "vitest";
import {
  bootstrapZeroAndForward,
  computeCurveSpreads,
  computeFundingCorridor,
  createMonotoneSpline,
  evaluateNelsonSiegel,
  fitNelsonSiegel,
  toCurvePoints
} from "../src/index.js";

const SAMPLE_PAR_RATES = {
  "1M": 4.29,
  "1.5M": 4.32,
  "2M": 4.38,
  "3M": 4.37,
  "4M": 4.47,
  "6M": 4.55,
  "1Y": 4.69,
  "2Y": 4.74,
  "3Y": 4.72,
  "5Y": 4.73,
  "7Y": 4.8,
  "10Y": 4.88,
  "20Y": 5.3,
  "30Y": 5.26
};

const SAMPLE_REAL_RATES = {
  "5Y": 2.64,
  "7Y": 2.71,
  "10Y": 2.79,
  "20Y": 3.03,
  "30Y": 3.17
};

describe("@parline/analytics", () => {
  it("interpolates exactly through knot points without overshoot", () => {
    const points = toCurvePoints(SAMPLE_PAR_RATES);
    const spline = createMonotoneSpline(points);

    for (const p of points) {
      expect(spline.evaluate(p.years)).toBeCloseTo(p.ratePct, 6);
    }

    // Between 1Y (4.69) and 2Y (4.74), monotone spline stays strictly bounded
    const mid = spline.evaluate(1.5);
    expect(mid).toBeGreaterThanOrEqual(4.69);
    expect(mid).toBeLessThanOrEqual(4.74);
  });

  it("bootstraps zero-coupon spot rates and 1Y forwards satisfying par pricing identity", () => {
    const points = toCurvePoints(SAMPLE_PAR_RATES);
    const result = bootstrapZeroAndForward(points, 10);

    expect(result.zeroNodes).toHaveLength(20);
    expect(result.oneYearForwards).toHaveLength(10);

    // At 0.5Y, semiannual par yield equals semiannual zero spot rate
    expect(result.zeroNodes[0]!.zeroSpotPct).toBeCloseTo(result.zeroNodes[0]!.parYieldPct, 3);

    // Verify 10Y par bond prices back to par (100%) using bootstrapped discount factors
    const node10Y = result.zeroNodes[19]!;
    const couponHalf = node10Y.parYieldPct / 100 / 2;
    let pv = 0;
    for (const node of result.zeroNodes) {
      pv += couponHalf * node.discountFactor;
    }
    pv += node10Y.discountFactor;
    expect(pv).toBeCloseTo(1.0, 4);

    // 5y5y forward rate should sit above 10Y spot on an upward-sloping 5Y->10Y segment
    expect(result.forward5y5yPct).not.toBeNull();
    expect(result.forward5y5yPct!).toBeGreaterThan(SAMPLE_PAR_RATES["10Y"]);
  });

  it("recovers exact parameters on noiseless synthetic Nelson-Siegel observations", () => {
    const trueB0 = 4.9;
    const trueB1 = -0.8;
    const trueB2 = -0.5;
    const trueLambda = 2.1;

    const tenors = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 20, 30];
    const synthetic = tenors.map((years) => ({
      tenor: `${years}Y`,
      years,
      ratePct: evaluateNelsonSiegel(years, trueB0, trueB1, trueB2, trueLambda)
    }));

    const fit = fitNelsonSiegel(synthetic);
    expect(fit.rmseBps).toBeLessThan(0.5);
    expect(fit.beta0).toBeCloseTo(trueB0, 1);
    expect(fit.beta1).toBeCloseTo(trueB1, 1);
    expect(fit.beta2).toBeCloseTo(trueB2, 1);
  });

  it("fits observed Treasury curve with low residual error", () => {
    const points = toCurvePoints(SAMPLE_PAR_RATES);
    const fit = fitNelsonSiegel(points);
    expect(fit.fittedPoints).toHaveLength(points.length);
    expect(fit.rmseBps).toBeLessThan(15);
  });

  it("computes spreads, butterfly, regime, and breakeven inflation", () => {
    const summary = computeCurveSpreads(SAMPLE_PAR_RATES, SAMPLE_REAL_RATES);
    expect(summary.spread2s10sBps).toBeCloseTo(14.0, 1);
    expect(summary.spread3m10yBps).toBeCloseTo(51.0, 1);
    expect(summary.spread5s30sBps).toBeCloseTo(53.0, 1);
    expect(summary.butterfly2s5s10sBps).toBeCloseTo(-16.0, 1);
    expect(summary.regime).toBe("flat");

    const be10 = summary.breakevens.find((b) => b.tenor === "10Y");
    expect(be10?.breakevenPct).toBeCloseTo(2.09, 2);
    expect(be10?.breakevenBps).toBeCloseTo(209.0, 1);
  });

  it("computes SOFR dispersion and corridor spreads cleanly even with missing legs", () => {
    const funding = computeFundingCorridor([
      {
        type: "SOFR",
        percentRate: 4.13,
        percentile1: 4.09,
        percentile25: 4.1,
        percentile75: 4.18,
        percentile99: 4.22,
        volumeInBillions: 3222
      },
      {
        type: "EFFR",
        percentRate: 4.14,
        percentile1: 4.12,
        percentile25: 4.13,
        percentile75: 4.15,
        percentile99: 4.2,
        volumeInBillions: 95
      },
      {
        type: "SOFRAI",
        percentRate: null,
        percentile1: null,
        percentile25: null,
        percentile75: null,
        percentile99: null,
        volumeInBillions: null
      }
    ]);

    expect(funding.sofrEffrSpreadBps).toBeCloseTo(-1.0, 1);
    expect(funding.sofrDispersionBps).toBeCloseTo(13.0, 1);
    expect(funding.sofrIqrBps).toBeCloseTo(8.0, 1);
    expect(funding.tgcrSofrSpreadBps).toBeNull();
  });
});
