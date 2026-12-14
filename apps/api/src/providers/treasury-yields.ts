import { normalizeTreasuryHeader } from "@parline/analytics";
import { fetchTextWithRetry, type FetchOptions } from "./http.js";

export type TreasuryCurveKind = "nominal" | "real";

export interface ParsedYieldCurveRow {
  readonly effectiveDate: string;
  readonly ratesByTenor: Record<string, number>;
}

function parseUsDateToIso(raw: string): string | null {
  const cleaned = raw.trim().replace(/^"|"$/g, "");
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cleaned);
  if (!match) return null;
  const month = match[1]!.padStart(2, "0");
  const day = match[2]!.padStart(2, "0");
  const year = match[3]!;
  return `${year}-${month}-${day}`;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseTreasuryYieldCsv(csvText: string): ParsedYieldCurveRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return [];
  }

  const headers = splitCsvLine(lines[0]!);
  const dateColIndex = headers.findIndex((h) => h.replace(/^"|"$/g, "").toLowerCase() === "date");
  if (dateColIndex === -1) {
    throw new Error("Treasury yield CSV header is missing Date column.");
  }

  const tenorColumns: Array<{ index: number; tenor: string }> = [];
  for (let i = 0; i < headers.length; i++) {
    if (i === dateColIndex) continue;
    const tenor = normalizeTreasuryHeader(headers[i]!);
    if (tenor !== null) {
      tenorColumns.push({ index: i, tenor });
    }
  }

  if (tenorColumns.length === 0) {
    throw new Error("Treasury yield CSV header contains no recognized tenor columns.");
  }

  const rows: ParsedYieldCurveRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cells = splitCsvLine(lines[r]!);
    const effectiveDate = parseUsDateToIso(cells[dateColIndex] ?? "");
    if (!effectiveDate) continue;

    const ratesByTenor: Record<string, number> = {};
    for (const col of tenorColumns) {
      const rawCell = (cells[col.index] ?? "").replace(/^"|"$/g, "").trim();
      if (rawCell === "" || rawCell.toUpperCase() === "N/A") continue;
      const numeric = Number(rawCell);
      if (Number.isFinite(numeric)) {
        ratesByTenor[col.tenor] = numeric;
      }
    }

    if (Object.keys(ratesByTenor).length > 0) {
      rows.push({ effectiveDate, ratesByTenor });
    }
  }

  return rows;
}

export function buildTreasuryYieldCsvUrl(year: number, kind: TreasuryCurveKind): string {
  const dataset =
    kind === "nominal" ? "daily_treasury_yield_curve" : "daily_treasury_real_yield_curve";
  return `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=${dataset}&field_tdr_date_value=${year}&_format=csv`;
}

export async function fetchTreasuryYieldCurves(
  year: number,
  kind: TreasuryCurveKind,
  options: FetchOptions
): Promise<ParsedYieldCurveRow[]> {
  const url = buildTreasuryYieldCsvUrl(year, kind);
  const csv = await fetchTextWithRetry(url, options);
  return parseTreasuryYieldCsv(csv);
}
