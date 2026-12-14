export type ParTenor =
  | "1M"
  | "1.5M"
  | "2M"
  | "3M"
  | "4M"
  | "6M"
  | "1Y"
  | "2Y"
  | "3Y"
  | "5Y"
  | "7Y"
  | "10Y"
  | "20Y"
  | "30Y";

export type RealTenor = "5Y" | "7Y" | "10Y" | "20Y" | "30Y";

export interface TenorDefinition {
  readonly tenor: ParTenor;
  readonly years: number;
  readonly label: string;
}

export interface CurvePoint {
  readonly tenor: string;
  readonly years: number;
  readonly ratePct: number;
}

export const PAR_TENOR_DEFINITIONS: readonly TenorDefinition[] = [
  { tenor: "1M", years: 1 / 12, label: "1 Month" },
  { tenor: "1.5M", years: 1.5 / 12, label: "1.5 Month" },
  { tenor: "2M", years: 2 / 12, label: "2 Month" },
  { tenor: "3M", years: 0.25, label: "3 Month" },
  { tenor: "4M", years: 4 / 12, label: "4 Month" },
  { tenor: "6M", years: 0.5, label: "6 Month" },
  { tenor: "1Y", years: 1, label: "1 Year" },
  { tenor: "2Y", years: 2, label: "2 Year" },
  { tenor: "3Y", years: 3, label: "3 Year" },
  { tenor: "5Y", years: 5, label: "5 Year" },
  { tenor: "7Y", years: 7, label: "7 Year" },
  { tenor: "10Y", years: 10, label: "10 Year" },
  { tenor: "20Y", years: 20, label: "20 Year" },
  { tenor: "30Y", years: 30, label: "30 Year" }
] as const;

export const REAL_TENORS: readonly RealTenor[] = ["5Y", "7Y", "10Y", "20Y", "30Y"] as const;

const TENOR_TO_YEARS = new Map<string, number>(
  PAR_TENOR_DEFINITIONS.map((item) => [item.tenor, item.years])
);

const HEADER_TO_PAR_TENOR: Record<string, ParTenor> = {
  "1 mo": "1M",
  "1.5 month": "1.5M",
  "1.5 mo": "1.5M",
  "2 mo": "2M",
  "3 mo": "3M",
  "4 mo": "4M",
  "6 mo": "6M",
  "1 yr": "1Y",
  "2 yr": "2Y",
  "3 yr": "3Y",
  "5 yr": "5Y",
  "7 yr": "7Y",
  "10 yr": "10Y",
  "20 yr": "20Y",
  "30 yr": "30Y"
};

export function tenorToYears(tenor: string): number {
  const years = TENOR_TO_YEARS.get(tenor);
  if (years === undefined) {
    throw new RangeError(`Unsupported Treasury tenor: ${tenor}`);
  }
  return years;
}

export function normalizeTreasuryHeader(rawHeader: string): ParTenor | null {
  const cleaned = rawHeader.trim().replace(/^"|"$/g, "").toLowerCase();
  return HEADER_TO_PAR_TENOR[cleaned] ?? null;
}

export function toCurvePoints(
  ratesByTenor: Readonly<Record<string, number | null | undefined>>
): CurvePoint[] {
  const points: CurvePoint[] = [];
  for (const def of PAR_TENOR_DEFINITIONS) {
    const val = ratesByTenor[def.tenor];
    if (typeof val === "number" && Number.isFinite(val)) {
      points.push({
        tenor: def.tenor,
        years: def.years,
        ratePct: val
      });
    }
  }
  return points;
}
