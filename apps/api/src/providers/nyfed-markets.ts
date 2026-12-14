import { z } from "zod";
import { fetchJsonWithRetry, type FetchOptions } from "./http.js";

const nyFedRefRateSchema = z.object({
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.string().min(1),
  percentRate: z.number().nullable().optional(),
  percentPercentile1: z.number().nullable().optional(),
  percentPercentile25: z.number().nullable().optional(),
  percentPercentile75: z.number().nullable().optional(),
  percentPercentile99: z.number().nullable().optional(),
  volumeInBillions: z.number().nullable().optional()
});

const nyFedRatesResponseSchema = z.object({
  refRates: z.array(nyFedRefRateSchema)
});

const nyFedRrpOpSchema = z.object({
  operationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  operationType: z.string().optional(),
  totalAmtSubmitted: z.number().nullable().optional(),
  totalAmtAccepted: z.number().nullable().optional(),
  note: z.string().nullable().optional()
});

const nyFedRrpResponseSchema = z.object({
  repo: z.object({
    operations: z.array(nyFedRrpOpSchema)
  })
});

const nyFedSomaRowSchema = z.object({
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bills: z.coerce.number().default(0),
  notesbonds: z.coerce.number().default(0),
  tips: z.coerce.number().default(0),
  frn: z.coerce.number().default(0),
  mbs: z.coerce.number().default(0),
  cmbs: z.coerce.number().default(0),
  agencies: z.coerce.number().default(0),
  total: z.coerce.number().default(0)
});

const nyFedSomaResponseSchema = z.object({
  soma: z.object({
    summary: z.array(nyFedSomaRowSchema)
  })
});

export interface NormalizedReferenceRate {
  readonly effectiveDate: string;
  readonly rateType: string;
  readonly percentRate: number | null;
  readonly percentile1: number | null;
  readonly percentile25: number | null;
  readonly percentile75: number | null;
  readonly percentile99: number | null;
  readonly volumeBillions: number | null;
}

export interface NormalizedRrpOperation {
  readonly operationDate: string;
  readonly totalAcceptedUsd: number | null;
  readonly totalSubmittedUsd: number | null;
  readonly note: string;
}

export interface NormalizedSomaHolding {
  readonly asOfDate: string;
  readonly billsUsd: number;
  readonly notesBondsUsd: number;
  readonly tipsUsd: number;
  readonly frnUsd: number;
  readonly mbsUsd: number;
  readonly cmbsUsd: number;
  readonly agenciesUsd: number;
  readonly totalUsd: number;
}

export function parseNyFedReferenceRates(payload: unknown): NormalizedReferenceRate[] {
  const parsed = nyFedRatesResponseSchema.parse(payload);
  return parsed.refRates.map((item) => ({
    effectiveDate: item.effectiveDate,
    rateType: item.type.toUpperCase(),
    percentRate: item.percentRate ?? null,
    percentile1: item.percentPercentile1 ?? null,
    percentile25: item.percentPercentile25 ?? null,
    percentile75: item.percentPercentile75 ?? null,
    percentile99: item.percentPercentile99 ?? null,
    volumeBillions: item.volumeInBillions ?? null
  }));
}

export function parseNyFedRrpOperations(payload: unknown): NormalizedRrpOperation[] {
  const parsed = nyFedRrpResponseSchema.parse(payload);
  return parsed.repo.operations.map((op) => ({
    operationDate: op.operationDate,
    totalAcceptedUsd: op.totalAmtAccepted ?? null,
    totalSubmittedUsd: op.totalAmtSubmitted ?? null,
    note: op.note ?? ""
  }));
}

export function parseNyFedSomaSummary(payload: unknown): NormalizedSomaHolding[] {
  const parsed = nyFedSomaResponseSchema.parse(payload);
  return parsed.soma.summary.map((row) => ({
    asOfDate: row.asOfDate,
    billsUsd: row.bills,
    notesBondsUsd: row.notesbonds,
    tipsUsd: row.tips,
    frnUsd: row.frn,
    mbsUsd: row.mbs,
    cmbsUsd: row.cmbs,
    agenciesUsd: row.agencies,
    totalUsd: row.total
  }));
}

export async function fetchNyFedReferenceRates(
  days: number,
  options: FetchOptions
): Promise<NormalizedReferenceRate[]> {
  const count = Math.min(Math.max(days, 1), 365);
  const [latestRaw, sofrRaw, effrRaw] = await Promise.all([
    fetchJsonWithRetry<unknown>(
      "https://markets.newyorkfed.org/api/rates/all/latest.json",
      options
    ),
    fetchJsonWithRetry<unknown>(
      `https://markets.newyorkfed.org/api/rates/secured/sofr/last/${count}.json`,
      options
    ),
    fetchJsonWithRetry<unknown>(
      `https://markets.newyorkfed.org/api/rates/unsecured/effr/last/${count}.json`,
      options
    )
  ]);

  const combined = new Map<string, NormalizedReferenceRate>();
  for (const row of [
    ...parseNyFedReferenceRates(sofrRaw),
    ...parseNyFedReferenceRates(effrRaw),
    ...parseNyFedReferenceRates(latestRaw)
  ]) {
    combined.set(`${row.effectiveDate}:${row.rateType}`, row);
  }
  return [...combined.values()];
}

export async function fetchNyFedRrpOperations(
  startDateIso: string,
  options: FetchOptions
): Promise<NormalizedRrpOperation[]> {
  const url = `https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json?startDate=${encodeURIComponent(startDateIso)}`;
  const raw = await fetchJsonWithRetry<unknown>(url, options);
  return parseNyFedRrpOperations(raw);
}

export async function fetchNyFedSomaHoldings(
  options: FetchOptions
): Promise<NormalizedSomaHolding[]> {
  const raw = await fetchJsonWithRetry<unknown>(
    "https://markets.newyorkfed.org/api/soma/summary.json",
    options
  );
  return parseNyFedSomaSummary(raw);
}
