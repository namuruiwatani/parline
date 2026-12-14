import type { DatabaseSync } from "node:sqlite";
import type { ReferenceRateInput } from "@parline/analytics";
import type { NormalizedAvgInterestRate, NormalizedDebtRow } from "../providers/fiscal-data.js";
import type {
  NormalizedReferenceRate,
  NormalizedRrpOperation,
  NormalizedSomaHolding
} from "../providers/nyfed-markets.js";
import type { ParsedYieldCurveRow } from "../providers/treasury-yields.js";

export interface StoredYieldCurve {
  readonly effectiveDate: string;
  readonly ratesByTenor: Record<string, number>;
  readonly syncedAt: string;
  readonly source: string;
}

export interface SyncRunRecord {
  readonly id: number;
  readonly provider: string;
  readonly status: string;
  readonly rowsUpserted: number;
  readonly errorMessage: string | null;
  readonly startedAt: string;
  readonly finishedAt: string;
}

function runInTransaction(db: DatabaseSync, fn: () => void): void {
  db.exec("BEGIN");
  try {
    fn();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export class ParlineRepository {
  constructor(private readonly db: DatabaseSync) {}

  upsertParCurves(rows: readonly ParsedYieldCurveRow[], source: string, syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO par_yield_curves (effective_date, rates_json, synced_at, source)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(effective_date) DO UPDATE SET
        rates_json = excluded.rates_json,
        synced_at = excluded.synced_at,
        source = excluded.source
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(row.effectiveDate, JSON.stringify(row.ratesByTenor), syncedAt, source);
      }
    });
    return rows.length;
  }

  upsertRealCurves(rows: readonly ParsedYieldCurveRow[], source: string, syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO real_yield_curves (effective_date, rates_json, synced_at, source)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(effective_date) DO UPDATE SET
        rates_json = excluded.rates_json,
        synced_at = excluded.synced_at,
        source = excluded.source
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(row.effectiveDate, JSON.stringify(row.ratesByTenor), syncedAt, source);
      }
    });
    return rows.length;
  }

  upsertReferenceRates(rows: readonly NormalizedReferenceRate[], syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO reference_rates (
        effective_date, rate_type, percent_rate, percentile_1, percentile_25,
        percentile_75, percentile_99, volume_billions, synced_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(effective_date, rate_type) DO UPDATE SET
        percent_rate = excluded.percent_rate,
        percentile_1 = excluded.percentile_1,
        percentile_25 = excluded.percentile_25,
        percentile_75 = excluded.percentile_75,
        percentile_99 = excluded.percentile_99,
        volume_billions = excluded.volume_billions,
        synced_at = excluded.synced_at
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(
          row.effectiveDate,
          row.rateType,
          row.percentRate,
          row.percentile1,
          row.percentile25,
          row.percentile75,
          row.percentile99,
          row.volumeBillions,
          syncedAt
        );
      }
    });
    return rows.length;
  }

  upsertRrpOperations(rows: readonly NormalizedRrpOperation[], syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO rrp_operations (
        operation_date, total_accepted_usd, total_submitted_usd, note, synced_at
      )
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(operation_date) DO UPDATE SET
        total_accepted_usd = excluded.total_accepted_usd,
        total_submitted_usd = excluded.total_submitted_usd,
        note = excluded.note,
        synced_at = excluded.synced_at
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(
          row.operationDate,
          row.totalAcceptedUsd,
          row.totalSubmittedUsd,
          row.note,
          syncedAt
        );
      }
    });
    return rows.length;
  }

  upsertSomaHoldings(rows: readonly NormalizedSomaHolding[], syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO soma_holdings (
        as_of_date, bills_usd, notes_bonds_usd, tips_usd, frn_usd,
        mbs_usd, cmbs_usd, agencies_usd, total_usd, synced_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(as_of_date) DO UPDATE SET
        bills_usd = excluded.bills_usd,
        notes_bonds_usd = excluded.notes_bonds_usd,
        tips_usd = excluded.tips_usd,
        frn_usd = excluded.frn_usd,
        mbs_usd = excluded.mbs_usd,
        cmbs_usd = excluded.cmbs_usd,
        agencies_usd = excluded.agencies_usd,
        total_usd = excluded.total_usd,
        synced_at = excluded.synced_at
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(
          row.asOfDate,
          row.billsUsd,
          row.notesBondsUsd,
          row.tipsUsd,
          row.frnUsd,
          row.mbsUsd,
          row.cmbsUsd,
          row.agenciesUsd,
          row.totalUsd,
          syncedAt
        );
      }
    });
    return rows.length;
  }

  upsertTreasuryDebt(rows: readonly NormalizedDebtRow[], syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO treasury_debt (
        record_date, debt_held_public_usd, intragov_hold_usd, total_debt_usd, synced_at
      )
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(record_date) DO UPDATE SET
        debt_held_public_usd = excluded.debt_held_public_usd,
        intragov_hold_usd = excluded.intragov_hold_usd,
        total_debt_usd = excluded.total_debt_usd,
        synced_at = excluded.synced_at
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(
          row.recordDate,
          row.debtHeldPublicUsd,
          row.intragovHoldUsd,
          row.totalDebtUsd,
          syncedAt
        );
      }
    });
    return rows.length;
  }

  upsertAvgInterestRates(rows: readonly NormalizedAvgInterestRate[], syncedAt: string): number {
    const stmt = this.db.prepare(`
      INSERT INTO avg_interest_rates (record_date, security_desc, avg_rate_pct, synced_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(record_date, security_desc) DO UPDATE SET
        avg_rate_pct = excluded.avg_rate_pct,
        synced_at = excluded.synced_at
    `);
    runInTransaction(this.db, () => {
      for (const row of rows) {
        stmt.run(row.recordDate, row.securityDesc, row.avgRatePct, syncedAt);
      }
    });
    return rows.length;
  }

  recordSyncRun(input: {
    provider: string;
    status: "ok" | "error";
    rowsUpserted: number;
    errorMessage: string | null;
    startedAt: string;
    finishedAt: string;
  }): void {
    this.db
      .prepare(
        `
        INSERT INTO sync_runs (provider, status, rows_upserted, error_message, started_at, finished_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        input.provider,
        input.status,
        input.rowsUpserted,
        input.errorMessage,
        input.startedAt,
        input.finishedAt
      );
  }

  getLatestSyncRunsByProvider(): SyncRunRecord[] {
    const rows = this.db
      .prepare(
        `
        SELECT sr.id, sr.provider, sr.status, sr.rows_upserted, sr.error_message, sr.started_at, sr.finished_at
        FROM sync_runs sr
        INNER JOIN (
          SELECT provider, MAX(id) AS max_id
          FROM sync_runs
          GROUP BY provider
        ) latest ON sr.id = latest.max_id
        ORDER BY sr.provider ASC
      `
      )
      .all() as Array<{
      id: number;
      provider: string;
      status: string;
      rows_upserted: number;
      error_message: string | null;
      started_at: string;
      finished_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      provider: r.provider,
      status: r.status,
      rowsUpserted: r.rows_upserted,
      errorMessage: r.error_message,
      startedAt: r.started_at,
      finishedAt: r.finished_at
    }));
  }

  hasAnyData(): boolean {
    const row = this.db.prepare("SELECT COUNT(*) AS cnt FROM par_yield_curves").get() as {
      cnt: number;
    };
    return row.cnt > 0;
  }

  getAvailableCurveDates(limit = 400): string[] {
    const rows = this.db
      .prepare("SELECT effective_date FROM par_yield_curves ORDER BY effective_date DESC LIMIT ?")
      .all(limit) as Array<{ effective_date: string }>;
    return rows.map((r) => r.effective_date);
  }

  getParCurve(date?: string): StoredYieldCurve | null {
    const row = date
      ? (this.db
          .prepare(
            "SELECT effective_date, rates_json, synced_at, source FROM par_yield_curves WHERE effective_date = ?"
          )
          .get(date) as
          | { effective_date: string; rates_json: string; synced_at: string; source: string }
          | undefined)
      : (this.db
          .prepare(
            "SELECT effective_date, rates_json, synced_at, source FROM par_yield_curves ORDER BY effective_date DESC LIMIT 1"
          )
          .get() as
          | { effective_date: string; rates_json: string; synced_at: string; source: string }
          | undefined);

    if (!row) return null;
    return {
      effectiveDate: row.effective_date,
      ratesByTenor: JSON.parse(row.rates_json) as Record<string, number>,
      syncedAt: row.synced_at,
      source: row.source
    };
  }

  getClosestParCurveOnOrBefore(targetDate: string): StoredYieldCurve | null {
    const row = this.db
      .prepare(
        "SELECT effective_date, rates_json, synced_at, source FROM par_yield_curves WHERE effective_date <= ? ORDER BY effective_date DESC LIMIT 1"
      )
      .get(targetDate) as
      { effective_date: string; rates_json: string; synced_at: string; source: string } | undefined;

    if (!row) return null;
    return {
      effectiveDate: row.effective_date,
      ratesByTenor: JSON.parse(row.rates_json) as Record<string, number>,
      syncedAt: row.synced_at,
      source: row.source
    };
  }

  getRealCurve(date?: string): StoredYieldCurve | null {
    const row = date
      ? (this.db
          .prepare(
            "SELECT effective_date, rates_json, synced_at, source FROM real_yield_curves WHERE effective_date = ?"
          )
          .get(date) as
          | { effective_date: string; rates_json: string; synced_at: string; source: string }
          | undefined)
      : (this.db
          .prepare(
            "SELECT effective_date, rates_json, synced_at, source FROM real_yield_curves ORDER BY effective_date DESC LIMIT 1"
          )
          .get() as
          | { effective_date: string; rates_json: string; synced_at: string; source: string }
          | undefined);

    if (!row) return null;
    return {
      effectiveDate: row.effective_date,
      ratesByTenor: JSON.parse(row.rates_json) as Record<string, number>,
      syncedAt: row.synced_at,
      source: row.source
    };
  }

  getCurveHistoryRows(days: number): Array<{
    effectiveDate: string;
    parRates: Record<string, number>;
    realRates: Record<string, number> | null;
  }> {
    const rows = this.db
      .prepare(
        `
        SELECT p.effective_date, p.rates_json AS par_json, r.rates_json AS real_json
        FROM par_yield_curves p
        LEFT JOIN real_yield_curves r ON p.effective_date = r.effective_date
        ORDER BY p.effective_date DESC
        LIMIT ?
      `
      )
      .all(days) as Array<{
      effective_date: string;
      par_json: string;
      real_json: string | null;
    }>;

    return rows.reverse().map((row) => ({
      effectiveDate: row.effective_date,
      parRates: JSON.parse(row.par_json) as Record<string, number>,
      realRates: row.real_json ? (JSON.parse(row.real_json) as Record<string, number>) : null
    }));
  }

  getLatestReferenceRatesByType(): Array<
    ReferenceRateInput & { effectiveDate: string; syncedAt: string }
  > {
    const rows = this.db
      .prepare(
        `
        SELECT rr.effective_date, rr.rate_type, rr.percent_rate, rr.percentile_1,
               rr.percentile_25, rr.percentile_75, rr.percentile_99, rr.volume_billions, rr.synced_at
        FROM reference_rates rr
        INNER JOIN (
          SELECT rate_type, MAX(effective_date) AS max_date
          FROM reference_rates
          WHERE percent_rate IS NOT NULL
          GROUP BY rate_type
        ) latest ON rr.rate_type = latest.rate_type AND rr.effective_date = latest.max_date
        ORDER BY rr.rate_type ASC
      `
      )
      .all() as Array<{
      effective_date: string;
      rate_type: string;
      percent_rate: number | null;
      percentile_1: number | null;
      percentile_25: number | null;
      percentile_75: number | null;
      percentile_99: number | null;
      volume_billions: number | null;
      synced_at: string;
    }>;

    return rows.map((r) => ({
      effectiveDate: r.effective_date,
      type: r.rate_type,
      percentRate: r.percent_rate,
      percentile1: r.percentile_1,
      percentile25: r.percentile_25,
      percentile75: r.percentile_75,
      percentile99: r.percentile_99,
      volumeInBillions: r.volume_billions,
      syncedAt: r.synced_at
    }));
  }

  getReferenceRateHistory(
    rateTypes: readonly string[],
    days: number
  ): Array<ReferenceRateInput & { effectiveDate: string }> {
    if (rateTypes.length === 0) return [];
    const placeholders = rateTypes.map(() => "?").join(", ");
    const sql = `
      SELECT effective_date, rate_type, percent_rate, percentile_1,
             percentile_25, percentile_75, percentile_99, volume_billions
      FROM reference_rates
      WHERE rate_type IN (${placeholders})
        AND percent_rate IS NOT NULL
        AND effective_date IN (
          SELECT DISTINCT effective_date
          FROM reference_rates
          WHERE percent_rate IS NOT NULL
          ORDER BY effective_date DESC
          LIMIT ?
        )
      ORDER BY effective_date ASC, rate_type ASC
    `;
    const rows = this.db.prepare(sql).all(...rateTypes, days) as Array<{
      effective_date: string;
      rate_type: string;
      percent_rate: number | null;
      percentile_1: number | null;
      percentile_25: number | null;
      percentile_75: number | null;
      percentile_99: number | null;
      volume_billions: number | null;
    }>;

    return rows.map((r) => ({
      effectiveDate: r.effective_date,
      type: r.rate_type,
      percentRate: r.percent_rate,
      percentile1: r.percentile_1,
      percentile25: r.percentile_25,
      percentile75: r.percentile_75,
      percentile99: r.percentile_99,
      volumeInBillions: r.volume_billions
    }));
  }

  getRrpHistory(days: number): NormalizedRrpOperation[] {
    const rows = this.db
      .prepare(
        `
        SELECT operation_date, total_accepted_usd, total_submitted_usd, note
        FROM rrp_operations
        ORDER BY operation_date DESC
        LIMIT ?
      `
      )
      .all(days) as Array<{
      operation_date: string;
      total_accepted_usd: number | null;
      total_submitted_usd: number | null;
      note: string;
    }>;

    return rows.reverse().map((r) => ({
      operationDate: r.operation_date,
      totalAcceptedUsd: r.total_accepted_usd,
      totalSubmittedUsd: r.total_submitted_usd,
      note: r.note
    }));
  }

  getSomaHistory(limit = 52): NormalizedSomaHolding[] {
    const rows = this.db
      .prepare(
        `
        SELECT as_of_date, bills_usd, notes_bonds_usd, tips_usd, frn_usd,
               mbs_usd, cmbs_usd, agencies_usd, total_usd
        FROM soma_holdings
        ORDER BY as_of_date DESC
        LIMIT ?
      `
      )
      .all(limit) as Array<{
      as_of_date: string;
      bills_usd: number;
      notes_bonds_usd: number;
      tips_usd: number;
      frn_usd: number;
      mbs_usd: number;
      cmbs_usd: number;
      agencies_usd: number;
      total_usd: number;
    }>;

    return rows.reverse().map((r) => ({
      asOfDate: r.as_of_date,
      billsUsd: r.bills_usd,
      notesBondsUsd: r.notes_bonds_usd,
      tipsUsd: r.tips_usd,
      frnUsd: r.frn_usd,
      mbsUsd: r.mbs_usd,
      cmbsUsd: r.cmbs_usd,
      agenciesUsd: r.agencies_usd,
      totalUsd: r.total_usd
    }));
  }

  getDebtHistory(days: number): NormalizedDebtRow[] {
    const rows = this.db
      .prepare(
        `
        SELECT record_date, debt_held_public_usd, intragov_hold_usd, total_debt_usd
        FROM treasury_debt
        ORDER BY record_date DESC
        LIMIT ?
      `
      )
      .all(days) as Array<{
      record_date: string;
      debt_held_public_usd: number;
      intragov_hold_usd: number;
      total_debt_usd: number;
    }>;

    return rows.reverse().map((r) => ({
      recordDate: r.record_date,
      debtHeldPublicUsd: r.debt_held_public_usd,
      intragovHoldUsd: r.intragov_hold_usd,
      totalDebtUsd: r.total_debt_usd
    }));
  }

  getLatestAvgInterestRates(): NormalizedAvgInterestRate[] {
    const latestRow = this.db
      .prepare("SELECT MAX(record_date) AS latest_date FROM avg_interest_rates")
      .get() as { latest_date: string | null };
    if (!latestRow.latest_date) return [];

    const rows = this.db
      .prepare(
        `
        SELECT record_date, security_desc, avg_rate_pct
        FROM avg_interest_rates
        WHERE record_date = ?
        ORDER BY avg_rate_pct DESC
      `
      )
      .all(latestRow.latest_date) as Array<{
      record_date: string;
      security_desc: string;
      avg_rate_pct: number;
    }>;

    return rows.map((r) => ({
      recordDate: r.record_date,
      securityDesc: r.security_desc,
      avgRatePct: r.avg_rate_pct
    }));
  }
}
