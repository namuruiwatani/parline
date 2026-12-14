import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  PAR_TENOR_DEFINITIONS,
  bootstrapZeroAndForward,
  computeCurveSpreads,
  computeFundingCorridor,
  fitNelsonSiegel,
  sampleSpline,
  toCurvePoints
} from "@parline/analytics";
import type { AppConfig } from "../config.js";
import type { ParlineRepository } from "../db/repository.js";
import type { SyncService } from "../services/sync-service.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const curvesQuerySchema = z.object({
  date: z.string().regex(isoDateRegex).optional(),
  compare: z.string().regex(isoDateRegex).optional()
});

const historyQuerySchema = z.object({
  days: z.coerce.number().int().min(5).max(730).default(90)
});

const fundingQuerySchema = z.object({
  days: z.coerce.number().int().min(5).max(365).default(60)
});

const fiscalQuerySchema = z.object({
  days: z.coerce.number().int().min(5).max(365).default(90)
});

const syncBodySchema = z
  .object({
    year: z.coerce.number().int().min(2015).max(2035).optional(),
    days: z.coerce.number().int().min(10).max(365).optional(),
    includePreviousYear: z.boolean().optional()
  })
  .optional();

function timingSafeBearerMatch(authHeader: string | undefined, expectedToken: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedToken);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const SPLINE_GRID_YEARS = [1 / 12, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30] as const;

export function registerApiRoutes(
  app: FastifyInstance,
  deps: {
    repo: ParlineRepository;
    syncService: SyncService;
    config: AppConfig;
  }
): void {
  const { repo, syncService, config } = deps;

  app.get(
    "/api/health",
    {
      schema: {
        description: "Returns API health, database readiness, and latest upstream sync runs.",
        tags: ["System"]
      }
    },
    async () => {
      const syncRuns = repo.getLatestSyncRunsByProvider();
      const hasData = repo.hasAnyData();
      const anyError = syncRuns.some((r) => r.status === "error");
      return {
        status: anyError ? "degraded" : "ok",
        hasData,
        timestamp: new Date().toISOString(),
        providers: syncRuns
      };
    }
  );

  app.get(
    "/api/overview",
    {
      schema: {
        description:
          "Returns latest snapshot across Treasury yield curve spreads, breakeven inflation, NY Fed funding rates, ON RRP, SOMA, and public debt.",
        tags: ["Overview"]
      }
    },
    async () => {
      const latestPar = repo.getParCurve();
      const latestReal = latestPar
        ? (repo.getRealCurve(latestPar.effectiveDate) ?? repo.getRealCurve())
        : repo.getRealCurve();

      const spreads = latestPar
        ? computeCurveSpreads(latestPar.ratesByTenor, latestReal?.ratesByTenor)
        : null;

      const latestRefRates = repo.getLatestReferenceRatesByType();
      const funding = computeFundingCorridor(latestRefRates);
      const sofrDate = latestRefRates.find((r) => r.type === "SOFR")?.effectiveDate ?? null;

      const rrpLatest = repo.getRrpHistory(1).at(-1) ?? null;
      const somaLatest = repo.getSomaHistory(1).at(-1) ?? null;
      const debtLatest = repo.getDebtHistory(1).at(-1) ?? null;
      const syncRuns = repo.getLatestSyncRunsByProvider();

      return {
        hasData: latestPar !== null || latestRefRates.length > 0,
        curve: latestPar
          ? {
              effectiveDate: latestPar.effectiveDate,
              realEffectiveDate: latestReal?.effectiveDate ?? null,
              yield2Y: latestPar.ratesByTenor["2Y"] ?? null,
              yield10Y: latestPar.ratesByTenor["10Y"] ?? null,
              yield30Y: latestPar.ratesByTenor["30Y"] ?? null,
              spreads
            }
          : null,
        funding: {
          asOfDate: sofrDate,
          corridor: funding
        },
        rrpLatest,
        somaLatest,
        debtLatest,
        providers: syncRuns
      };
    }
  );

  app.get(
    "/api/curves",
    {
      schema: {
        description:
          "Returns Treasury nominal par curve, TIPS real curve, breakeven inflation, monotone spline samples, Nelson-Siegel fit, bootstrapped zero/forward curves, and optional date comparison.",
        tags: ["Yield Curves"]
      }
    },
    async (request, reply) => {
      const parsedQuery = curvesQuerySchema.safeParse(request.query);
      if (!parsedQuery.success) {
        return reply.status(400).send({
          error: "Invalid query parameters",
          details: parsedQuery.error.flatten()
        });
      }

      const { date, compare } = parsedQuery.data;
      const par = repo.getParCurve(date);
      if (!par) {
        return reply.status(404).send({
          error: date
            ? `No Treasury par curve found for ${date}.`
            : "No Treasury yield curves loaded yet. Trigger POST /api/sync to fetch official feeds."
        });
      }

      const real = repo.getRealCurve(par.effectiveDate);
      const parPoints = toCurvePoints(par.ratesByTenor);
      const realPoints = real ? toCurvePoints(real.ratesByTenor) : [];
      const spreads = computeCurveSpreads(par.ratesByTenor, real?.ratesByTenor);
      const splineSamples = parPoints.length >= 2 ? sampleSpline(parPoints, SPLINE_GRID_YEARS) : [];
      const nelsonSiegel = parPoints.length >= 4 ? fitNelsonSiegel(parPoints) : null;
      const bootstrap = parPoints.length >= 2 ? bootstrapZeroAndForward(parPoints, 30) : null;

      let comparison: {
        effectiveDate: string;
        parPoints: ReturnType<typeof toCurvePoints>;
        diffBpsByTenor: Array<{
          tenor: string;
          years: number;
          currentPct: number;
          comparePct: number;
          diffBps: number;
        }>;
      } | null = null;

      if (compare) {
        const compCurve = repo.getClosestParCurveOnOrBefore(compare);
        if (compCurve) {
          const compPoints = toCurvePoints(compCurve.ratesByTenor);
          const diffBpsByTenor = PAR_TENOR_DEFINITIONS.flatMap((def) => {
            const curr = par.ratesByTenor[def.tenor];
            const prev = compCurve.ratesByTenor[def.tenor];
            if (typeof curr !== "number" || typeof prev !== "number") return [];
            return [
              {
                tenor: def.tenor,
                years: def.years,
                currentPct: curr,
                comparePct: prev,
                diffBps: Number(((curr - prev) * 100).toFixed(1))
              }
            ];
          });
          comparison = {
            effectiveDate: compCurve.effectiveDate,
            parPoints: compPoints,
            diffBpsByTenor
          };
        }
      }

      return {
        effectiveDate: par.effectiveDate,
        syncedAt: par.syncedAt,
        source: par.source,
        realEffectiveDate: real?.effectiveDate ?? null,
        parPoints,
        realPoints,
        splineSamples,
        nelsonSiegel,
        zeroNodes: bootstrap?.zeroNodes ?? [],
        oneYearForwards: bootstrap?.oneYearForwards ?? [],
        forward5y5yPct: bootstrap?.forward5y5yPct ?? null,
        spreads,
        comparison,
        availableDates: repo.getAvailableCurveDates(400)
      };
    }
  );

  app.get(
    "/api/curves/history",
    {
      schema: {
        description:
          "Returns historical Treasury spreads, nominal 10Y, TIPS 10Y, and 10Y breakeven inflation.",
        tags: ["Yield Curves"]
      }
    },
    async (request, reply) => {
      const parsed = historyQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid query parameters",
          details: parsed.error.flatten()
        });
      }

      const rows = repo.getCurveHistoryRows(parsed.data.days);
      const series = rows.map((row) => {
        const spreads = computeCurveSpreads(row.parRates, row.realRates ?? undefined);
        const be10 = spreads.breakevens.find((b) => b.tenor === "10Y");
        return {
          effectiveDate: row.effectiveDate,
          yield3M: row.parRates["3M"] ?? null,
          yield2Y: row.parRates["2Y"] ?? null,
          yield10Y: row.parRates["10Y"] ?? null,
          yield30Y: row.parRates["30Y"] ?? null,
          real10Y: row.realRates?.["10Y"] ?? null,
          breakeven10Y: be10?.breakevenPct ?? null,
          spread2s10sBps: spreads.spread2s10sBps,
          spread3m10yBps: spreads.spread3m10yBps,
          regime: spreads.regime
        };
      });

      return { days: parsed.data.days, series };
    }
  );

  app.get(
    "/api/funding",
    {
      schema: {
        description:
          "Returns NY Fed secured/unsecured reference rates, SOFR percentile bands, ON RRP operations, and SOMA holdings.",
        tags: ["Funding & Plumbing"]
      }
    },
    async (request, reply) => {
      const parsed = fundingQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid query parameters",
          details: parsed.error.flatten()
        });
      }

      const days = parsed.data.days;
      const latestRates = repo.getLatestReferenceRatesByType();
      const corridor = computeFundingCorridor(latestRates);

      const historyRows = repo.getReferenceRateHistory(
        ["SOFR", "EFFR", "TGCR", "BGCR", "OBFR"],
        days
      );
      const byDate = new Map<
        string,
        {
          effectiveDate: string;
          sofrPct: number | null;
          sofrP1: number | null;
          sofrP25: number | null;
          sofrP75: number | null;
          sofrP99: number | null;
          sofrVolumeBillions: number | null;
          effrPct: number | null;
          effrVolumeBillions: number | null;
          sofrEffrSpreadBps: number | null;
          dispersionBps: number | null;
        }
      >();

      for (const r of historyRows) {
        let entry = byDate.get(r.effectiveDate);
        if (!entry) {
          entry = {
            effectiveDate: r.effectiveDate,
            sofrPct: null,
            sofrP1: null,
            sofrP25: null,
            sofrP75: null,
            sofrP99: null,
            sofrVolumeBillions: null,
            effrPct: null,
            effrVolumeBillions: null,
            sofrEffrSpreadBps: null,
            dispersionBps: null
          };
          byDate.set(r.effectiveDate, entry);
        }

        if (r.type === "SOFR") {
          entry.sofrPct = r.percentRate;
          entry.sofrP1 = r.percentile1;
          entry.sofrP25 = r.percentile25;
          entry.sofrP75 = r.percentile75;
          entry.sofrP99 = r.percentile99;
          entry.sofrVolumeBillions = r.volumeInBillions;
          if (r.percentile99 !== null && r.percentile1 !== null) {
            entry.dispersionBps = Number(((r.percentile99 - r.percentile1) * 100).toFixed(1));
          }
        } else if (r.type === "EFFR") {
          entry.effrPct = r.percentRate;
          entry.effrVolumeBillions = r.volumeInBillions;
        }
      }

      for (const entry of byDate.values()) {
        if (entry.sofrPct !== null && entry.effrPct !== null) {
          entry.sofrEffrSpreadBps = Number(((entry.sofrPct - entry.effrPct) * 100).toFixed(1));
        }
      }

      return {
        days,
        latestRates,
        corridor,
        rateHistory: [...byDate.values()],
        rrpHistory: repo.getRrpHistory(days),
        somaHistory: repo.getSomaHistory(52)
      };
    }
  );

  app.get(
    "/api/fiscal",
    {
      schema: {
        description:
          "Returns U.S. Treasury Debt to the Penny series and latest monthly Weighted Average Interest Rates.",
        tags: ["Fiscal"]
      }
    },
    async (request, reply) => {
      const parsed = fiscalQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid query parameters",
          details: parsed.error.flatten()
        });
      }

      return {
        days: parsed.data.days,
        debtHistory: repo.getDebtHistory(parsed.data.days),
        avgInterestRates: repo.getLatestAvgInterestRates()
      };
    }
  );

  app.post(
    "/api/sync",
    {
      schema: {
        description: "Triggers a live refresh from U.S. Treasury and NY Fed feeds.",
        tags: ["System"]
      }
    },
    async (request, reply) => {
      if (config.syncToken) {
        const authorized = timingSafeBearerMatch(request.headers.authorization, config.syncToken);
        if (!authorized) {
          return reply.status(401).send({ error: "Unauthorized sync request." });
        }
      }

      const parsedBody = syncBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return reply.status(400).send({
          error: "Invalid sync request body",
          details: parsedBody.error.flatten()
        });
      }

      const body = parsedBody.data ?? {};
      const report = await syncService.syncAll({
        ...(body.year !== undefined ? { year: body.year } : {}),
        ...(body.days !== undefined ? { days: body.days } : {}),
        ...(body.includePreviousYear !== undefined
          ? { includePreviousYear: body.includePreviousYear }
          : {})
      });
      const statusCode = report.succeededCount === 0 ? 503 : 200;
      return reply.status(statusCode).send(report);
    }
  );
}
