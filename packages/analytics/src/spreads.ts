import { REAL_TENORS, type RealTenor } from "./tenors.js";

export type CurveRegime = "inverted" | "flat" | "normal" | "steep";

export interface BreakevenPoint {
  readonly tenor: RealTenor;
  readonly nominalPct: number;
  readonly realPct: number;
  readonly breakevenPct: number;
  readonly breakevenBps: number;
}

export interface CurveSpreadSummary {
  readonly spread2s10sBps: number | null;
  readonly spread3m10yBps: number | null;
  readonly spread5s30sBps: number | null;
  readonly butterfly2s5s10sBps: number | null;
  readonly regime: CurveRegime | null;
  readonly breakevens: readonly BreakevenPoint[];
}

export interface ReferenceRateInput {
  readonly type: string;
  readonly percentRate: number | null;
  readonly percentile1: number | null;
  readonly percentile25: number | null;
  readonly percentile75: number | null;
  readonly percentile99: number | null;
  readonly volumeInBillions: number | null;
}

export interface FundingCorridorSummary {
  readonly sofrPct: number | null;
  readonly effrPct: number | null;
  readonly tgcrPct: number | null;
  readonly bgcrPct: number | null;
  readonly obfrPct: number | null;
  readonly sofrVolumeBillions: number | null;
  readonly sofrEffrSpreadBps: number | null;
  readonly tgcrSofrSpreadBps: number | null;
  readonly sofrDispersionBps: number | null;
  readonly sofrIqrBps: number | null;
}

function diffBps(a: number | null | undefined, b: number | null | undefined): number | null {
  if (
    typeof a !== "number" ||
    typeof b !== "number" ||
    !Number.isFinite(a) ||
    !Number.isFinite(b)
  ) {
    return null;
  }
  return Number(((a - b) * 100).toFixed(1));
}

export function classifyCurveRegime(spread2s10sBps: number | null): CurveRegime | null {
  if (spread2s10sBps === null) return null;
  if (spread2s10sBps < -5) return "inverted";
  if (Math.abs(spread2s10sBps) <= 15) return "flat";
  if (spread2s10sBps > 100) return "steep";
  return "normal";
}

export function computeCurveSpreads(
  nominalRates: Readonly<Record<string, number | null | undefined>>,
  realRates?: Readonly<Record<string, number | null | undefined>>
): CurveSpreadSummary {
  const y3m = nominalRates["3M"];
  const y2 = nominalRates["2Y"];
  const y5 = nominalRates["5Y"];
  const y10 = nominalRates["10Y"];
  const y30 = nominalRates["30Y"];

  const spread2s10sBps = diffBps(y10, y2);
  const spread3m10yBps = diffBps(y10, y3m);
  const spread5s30sBps = diffBps(y30, y5);

  let butterfly2s5s10sBps: number | null = null;
  if (
    typeof y2 === "number" &&
    typeof y5 === "number" &&
    typeof y10 === "number" &&
    Number.isFinite(y2) &&
    Number.isFinite(y5) &&
    Number.isFinite(y10)
  ) {
    butterfly2s5s10sBps = Number(((2 * y5 - y2 - y10) * 100).toFixed(1));
  }

  const breakevens: BreakevenPoint[] = [];
  if (realRates) {
    for (const tenor of REAL_TENORS) {
      const nom = nominalRates[tenor];
      const real = realRates[tenor];
      if (
        typeof nom === "number" &&
        typeof real === "number" &&
        Number.isFinite(nom) &&
        Number.isFinite(real)
      ) {
        const be = Number((nom - real).toFixed(4));
        breakevens.push({
          tenor,
          nominalPct: Number(nom.toFixed(4)),
          realPct: Number(real.toFixed(4)),
          breakevenPct: be,
          breakevenBps: Number((be * 100).toFixed(1))
        });
      }
    }
  }

  return {
    spread2s10sBps,
    spread3m10yBps,
    spread5s30sBps,
    butterfly2s5s10sBps,
    regime: classifyCurveRegime(spread2s10sBps),
    breakevens
  };
}

export function computeFundingCorridor(
  rates: readonly ReferenceRateInput[]
): FundingCorridorSummary {
  const byType = new Map<string, ReferenceRateInput>();
  for (const r of rates) {
    byType.set(r.type.toUpperCase(), r);
  }

  const sofr = byType.get("SOFR");
  const effr = byType.get("EFFR");
  const tgcr = byType.get("TGCR");
  const bgcr = byType.get("BGCR");
  const obfr = byType.get("OBFR");

  return {
    sofrPct: sofr?.percentRate ?? null,
    effrPct: effr?.percentRate ?? null,
    tgcrPct: tgcr?.percentRate ?? null,
    bgcrPct: bgcr?.percentRate ?? null,
    obfrPct: obfr?.percentRate ?? null,
    sofrVolumeBillions: sofr?.volumeInBillions ?? null,
    sofrEffrSpreadBps: diffBps(sofr?.percentRate, effr?.percentRate),
    tgcrSofrSpreadBps: diffBps(tgcr?.percentRate, sofr?.percentRate),
    sofrDispersionBps: diffBps(sofr?.percentile99, sofr?.percentile1),
    sofrIqrBps: diffBps(sofr?.percentile75, sofr?.percentile25)
  };
}
