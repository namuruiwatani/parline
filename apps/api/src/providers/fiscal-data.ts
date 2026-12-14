import { z } from "zod";
import { fetchJsonWithRetry, type FetchOptions } from "./http.js";

const debtRowSchema = z.object({
  record_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  debt_held_public_amt: z.coerce.number(),
  intragov_hold_amt: z.coerce.number(),
  tot_pub_debt_out_amt: z.coerce.number()
});

const debtResponseSchema = z.object({
  data: z.array(debtRowSchema)
});

const avgRateRowSchema = z.object({
  record_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  security_desc: z.string().min(1),
  avg_interest_rate_amt: z.coerce.number()
});

const avgRateResponseSchema = z.object({
  data: z.array(avgRateRowSchema)
});

export interface NormalizedDebtRow {
  readonly recordDate: string;
  readonly debtHeldPublicUsd: number;
  readonly intragovHoldUsd: number;
  readonly totalDebtUsd: number;
}

export interface NormalizedAvgInterestRate {
  readonly recordDate: string;
  readonly securityDesc: string;
  readonly avgRatePct: number;
}

export function parseFiscalDebtResponse(payload: unknown): NormalizedDebtRow[] {
  const parsed = debtResponseSchema.parse(payload);
  return parsed.data.map((row) => ({
    recordDate: row.record_date,
    debtHeldPublicUsd: row.debt_held_public_amt,
    intragovHoldUsd: row.intragov_hold_amt,
    totalDebtUsd: row.tot_pub_debt_out_amt
  }));
}

export function parseFiscalAvgRatesResponse(payload: unknown): NormalizedAvgInterestRate[] {
  const parsed = avgRateResponseSchema.parse(payload);
  return parsed.data.map((row) => ({
    recordDate: row.record_date,
    securityDesc: row.security_desc,
    avgRatePct: row.avg_interest_rate_amt
  }));
}

export async function fetchFiscalDebt(
  limit: number,
  options: FetchOptions
): Promise<NormalizedDebtRow[]> {
  const pageSize = Math.min(Math.max(limit, 1), 365);
  const url = `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=${pageSize}`;
  const raw = await fetchJsonWithRetry<unknown>(url, options);
  return parseFiscalDebtResponse(raw);
}

export async function fetchFiscalAvgRates(
  limit: number,
  options: FetchOptions
): Promise<NormalizedAvgInterestRate[]> {
  const pageSize = Math.min(Math.max(limit, 1), 200);
  const url = `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=${pageSize}`;
  const raw = await fetchJsonWithRetry<unknown>(url, options);
  return parseFiscalAvgRatesResponse(raw);
}
