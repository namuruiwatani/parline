import type { AppConfig } from "../config.js";
import type { ParlineRepository } from "../db/repository.js";
import { fetchFiscalAvgRates, fetchFiscalDebt } from "../providers/fiscal-data.js";
import type { FetchOptions } from "../providers/http.js";
import {
  fetchNyFedReferenceRates,
  fetchNyFedRrpOperations,
  fetchNyFedSomaHoldings
} from "../providers/nyfed-markets.js";
import { fetchTreasuryYieldCurves } from "../providers/treasury-yields.js";

export interface ProviderSyncOutcome {
  readonly provider: string;
  readonly status: "ok" | "error";
  readonly rowsUpserted: number;
  readonly errorMessage: string | null;
  readonly durationMs: number;
}

export interface SyncReport {
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly outcomes: readonly ProviderSyncOutcome[];
  readonly succeededCount: number;
  readonly failedCount: number;
}

export interface SyncOptions {
  readonly year?: number;
  readonly days?: number;
  readonly includePreviousYear?: boolean;
}

function isoDaysAgo(days: number): string {
  const date = new Date(Date.now() - days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export class SyncService {
  private activeSync: Promise<SyncReport> | null = null;

  constructor(
    private readonly repo: ParlineRepository,
    private readonly config: AppConfig
  ) {}

  async syncAll(options: SyncOptions = {}): Promise<SyncReport> {
    if (this.activeSync) {
      return this.activeSync;
    }

    const promise = this.runSync(options).finally(() => {
      this.activeSync = null;
    });
    this.activeSync = promise;
    return promise;
  }

  private async runSync(options: SyncOptions): Promise<SyncReport> {
    const startedAt = new Date().toISOString();
    const currentYear = options.year ?? new Date().getUTCFullYear();
    const days = options.days ?? 120;
    const includePreviousYear = options.includePreviousYear ?? !this.repo.hasAnyData();

    const fetchOptions: FetchOptions = {
      timeoutMs: this.config.httpTimeoutMs,
      userAgent: this.config.userAgent,
      retries: 2
    };

    const years = includePreviousYear ? [currentYear - 1, currentYear] : [currentYear];

    const tasks: Array<{ provider: string; run: () => Promise<number> }> = [
      {
        provider: "treasury_par_curves",
        run: async () => {
          const batches = await Promise.all(
            years.map((y) => fetchTreasuryYieldCurves(y, "nominal", fetchOptions))
          );
          const merged = batches.flat();
          return this.repo.upsertParCurves(
            merged,
            "home.treasury.gov/daily_treasury_yield_curve",
            new Date().toISOString()
          );
        }
      },
      {
        provider: "treasury_real_curves",
        run: async () => {
          const batches = await Promise.all(
            years.map((y) => fetchTreasuryYieldCurves(y, "real", fetchOptions))
          );
          const merged = batches.flat();
          return this.repo.upsertRealCurves(
            merged,
            "home.treasury.gov/daily_treasury_real_yield_curve",
            new Date().toISOString()
          );
        }
      },
      {
        provider: "nyfed_reference_rates",
        run: async () => {
          const rows = await fetchNyFedReferenceRates(days, fetchOptions);
          return this.repo.upsertReferenceRates(rows, new Date().toISOString());
        }
      },
      {
        provider: "nyfed_rrp",
        run: async () => {
          const rows = await fetchNyFedRrpOperations(isoDaysAgo(days), fetchOptions);
          return this.repo.upsertRrpOperations(rows, new Date().toISOString());
        }
      },
      {
        provider: "nyfed_soma",
        run: async () => {
          const rows = await fetchNyFedSomaHoldings(fetchOptions);
          return this.repo.upsertSomaHoldings(rows, new Date().toISOString());
        }
      },
      {
        provider: "fiscal_debt",
        run: async () => {
          const rows = await fetchFiscalDebt(days, fetchOptions);
          return this.repo.upsertTreasuryDebt(rows, new Date().toISOString());
        }
      },
      {
        provider: "fiscal_avg_rates",
        run: async () => {
          const rows = await fetchFiscalAvgRates(60, fetchOptions);
          return this.repo.upsertAvgInterestRates(rows, new Date().toISOString());
        }
      }
    ];

    const outcomes = await Promise.all(
      tasks.map(async (task): Promise<ProviderSyncOutcome> => {
        const taskStart = Date.now();
        const taskStartedIso = new Date(taskStart).toISOString();
        try {
          const rowsUpserted = await task.run();
          const finishedAt = new Date().toISOString();
          this.repo.recordSyncRun({
            provider: task.provider,
            status: "ok",
            rowsUpserted,
            errorMessage: null,
            startedAt: taskStartedIso,
            finishedAt
          });
          return {
            provider: task.provider,
            status: "ok",
            rowsUpserted,
            errorMessage: null,
            durationMs: Date.now() - taskStart
          };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const finishedAt = new Date().toISOString();
          this.repo.recordSyncRun({
            provider: task.provider,
            status: "error",
            rowsUpserted: 0,
            errorMessage: message,
            startedAt: taskStartedIso,
            finishedAt
          });
          return {
            provider: task.provider,
            status: "error",
            rowsUpserted: 0,
            errorMessage: message,
            durationMs: Date.now() - taskStart
          };
        }
      })
    );

    const finishedAt = new Date().toISOString();
    const succeededCount = outcomes.filter((o) => o.status === "ok").length;
    return {
      startedAt,
      finishedAt,
      outcomes,
      succeededCount,
      failedCount: outcomes.length - succeededCount
    };
  }
}
