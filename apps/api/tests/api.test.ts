import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import type { AppConfig } from "../src/config.js";

const TEST_CONFIG: AppConfig = {
  port: 0,
  host: "127.0.0.1",
  logLevel: "silent",
  dbPath: ":memory:",
  syncToken: "test-secret-token",
  corsOrigins: ["http://localhost:5173"],
  httpTimeoutMs: 5000,
  userAgent: "parline-test/1.0"
};

describe("Parline Fastify API", () => {
  let built: BuiltApp;

  beforeEach(async () => {
    built = await buildApp(TEST_CONFIG);

    const now = "2026-12-12T00:00:00.000Z";
    built.repo.upsertParCurves(
      [
        {
          effectiveDate: "2026-12-04",
          ratesByTenor: {
            "1M": 4.35,
            "3M": 4.4,
            "6M": 4.5,
            "1Y": 4.65,
            "2Y": 4.8,
            "3Y": 4.78,
            "5Y": 4.79,
            "7Y": 4.82,
            "10Y": 4.85,
            "20Y": 5.25,
            "30Y": 5.21
          }
        },
        {
          effectiveDate: "2026-12-11",
          ratesByTenor: {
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
          }
        }
      ],
      "test-fixture",
      now
    );

    built.repo.upsertRealCurves(
      [
        {
          effectiveDate: "2026-12-11",
          ratesByTenor: {
            "5Y": 2.64,
            "7Y": 2.71,
            "10Y": 2.79,
            "20Y": 3.03,
            "30Y": 3.17
          }
        }
      ],
      "test-fixture",
      now
    );

    built.repo.upsertReferenceRates(
      [
        {
          effectiveDate: "2026-12-11",
          rateType: "SOFR",
          percentRate: 4.13,
          percentile1: 4.09,
          percentile25: 4.1,
          percentile75: 4.18,
          percentile99: 4.22,
          volumeBillions: 3222
        },
        {
          effectiveDate: "2026-12-11",
          rateType: "EFFR",
          percentRate: 4.14,
          percentile1: 4.12,
          percentile25: 4.13,
          percentile75: 4.15,
          percentile99: 4.2,
          volumeBillions: 95
        }
      ],
      now
    );

    built.repo.upsertRrpOperations(
      [
        {
          operationDate: "2026-12-11",
          totalAcceptedUsd: 376_000_000,
          totalSubmittedUsd: null,
          note: ""
        }
      ],
      now
    );

    built.repo.upsertSomaHoldings(
      [
        {
          asOfDate: "2026-12-09",
          billsUsd: 594_705_926_700,
          notesBondsUsd: 3_595_906_194_600,
          tipsUsd: 279_614_125_800,
          frnUsd: 22_873_047_100,
          mbsUsd: 1_862_286_084_456.7,
          cmbsUsd: 7_304_269_410.7,
          agenciesUsd: 2_347_000_000,
          totalUsd: 6_365_036_648_067.4
        }
      ],
      now
    );

    built.repo.upsertTreasuryDebt(
      [
        {
          recordDate: "2026-12-10",
          debtHeldPublicUsd: 33_040_958_290_939.96,
          intragovHoldUsd: 7_765_807_296_506.3,
          totalDebtUsd: 40_806_765_587_446.26
        }
      ],
      now
    );

    built.repo.upsertAvgInterestRates(
      [
        {
          recordDate: "2026-11-30",
          securityDesc: "Treasury Bills",
          avgRatePct: 4.101
        }
      ],
      now
    );
  });

  afterEach(async () => {
    await built.app.close();
  });

  it("returns health and overview snapshots from persisted records", async () => {
    const healthRes = await built.app.inject({ method: "GET", url: "/api/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().hasData).toBe(true);

    const overviewRes = await built.app.inject({ method: "GET", url: "/api/overview" });
    expect(overviewRes.statusCode).toBe(200);
    const overview = overviewRes.json();
    expect(overview.curve.effectiveDate).toBe("2026-12-11");
    expect(overview.curve.spreads.spread2s10sBps).toBe(14);
    expect(overview.funding.corridor.sofrEffrSpreadBps).toBe(-1);
    expect(overview.debtLatest.recordDate).toBe("2026-12-10");
  });

  it("computes curve comparison diffs, Nelson-Siegel fit, and forwards on /api/curves", async () => {
    const res = await built.app.inject({
      method: "GET",
      url: "/api/curves?date=2026-12-11&compare=2026-12-04"
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.parPoints).toHaveLength(14);
    expect(body.nelsonSiegel.rmseBps).toBeLessThan(15);
    expect(body.zeroNodes.length).toBeGreaterThan(10);
    expect(body.comparison.effectiveDate).toBe("2026-12-04");
    const diff2y = body.comparison.diffBpsByTenor.find((d: { tenor: string }) => d.tenor === "2Y");
    expect(diff2y.diffBps).toBe(-6);
  });

  it("validates query inputs and returns 400/404 properly", async () => {
    const badDate = await built.app.inject({ method: "GET", url: "/api/curves?date=not-a-date" });
    expect(badDate.statusCode).toBe(400);

    const missingDate = await built.app.inject({
      method: "GET",
      url: "/api/curves?date=2020-01-01"
    });
    expect(missingDate.statusCode).toBe(404);
  });

  it("returns funding, history, and fiscal series", async () => {
    const [histRes, fundRes, fiscalRes] = await Promise.all([
      built.app.inject({ method: "GET", url: "/api/curves/history?days=30" }),
      built.app.inject({ method: "GET", url: "/api/funding?days=30" }),
      built.app.inject({ method: "GET", url: "/api/fiscal?days=30" })
    ]);

    expect(histRes.statusCode).toBe(200);
    expect(histRes.json().series).toHaveLength(2);

    expect(fundRes.statusCode).toBe(200);
    expect(fundRes.json().rateHistory[0].dispersionBps).toBe(13);
    expect(fundRes.json().somaHistory).toHaveLength(1);

    expect(fiscalRes.statusCode).toBe(200);
    expect(fiscalRes.json().avgInterestRates[0].avgRatePct).toBe(4.101);
  });

  it("protects POST /api/sync when PARLINE_SYNC_TOKEN is configured", async () => {
    const unauth = await built.app.inject({ method: "POST", url: "/api/sync" });
    expect(unauth.statusCode).toBe(401);

    const wrong = await built.app.inject({
      method: "POST",
      url: "/api/sync",
      headers: { authorization: "Bearer wrong-token" }
    });
    expect(wrong.statusCode).toBe(401);
  });
});
