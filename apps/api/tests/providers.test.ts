import { describe, expect, it } from "vitest";
import {
  parseFiscalAvgRatesResponse,
  parseFiscalDebtResponse
} from "../src/providers/fiscal-data.js";
import {
  parseNyFedReferenceRates,
  parseNyFedRrpOperations,
  parseNyFedSomaSummary
} from "../src/providers/nyfed-markets.js";
import { parseTreasuryYieldCsv } from "../src/providers/treasury-yields.js";

describe("Upstream feed parsers", () => {
  it("parses U.S. Treasury nominal par yield curve CSV including 1.5 Month and N/A cells", () => {
    const csv = [
      'Date,"1 Mo","1.5 Month","2 Mo","3 Mo","4 Mo","6 Mo","1 Yr","2 Yr","3 Yr","5 Yr","7 Yr","10 Yr","20 Yr","30 Yr"',
      "12/11/2026,4.29,4.32,4.38,4.37,4.47,4.55,4.69,4.74,4.72,4.73,4.80,4.88,5.30,5.26",
      "12/10/2026,4.29,N/A,4.38,4.36,4.47,4.54,4.70,4.78,4.75,4.78,4.84,4.93,5.35,5.30"
    ].join("\n");

    const rows = parseTreasuryYieldCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.effectiveDate).toBe("2026-12-11");
    expect(rows[0]!.ratesByTenor["1.5M"]).toBe(4.32);
    expect(rows[0]!.ratesByTenor["10Y"]).toBe(4.88);
    expect(rows[1]!.effectiveDate).toBe("2026-12-10");
    expect(rows[1]!.ratesByTenor["1.5M"]).toBeUndefined();
  });

  it("parses U.S. Treasury TIPS real yield curve CSV", () => {
    const csv = [
      'Date,"5 YR","7 YR","10 YR","20 YR","30 YR"',
      "12/11/2026,2.64,2.71,2.79,3.03,3.17"
    ].join("\n");

    const rows = parseTreasuryYieldCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.ratesByTenor).toEqual({
      "5Y": 2.64,
      "7Y": 2.71,
      "10Y": 2.79,
      "20Y": 3.03,
      "30Y": 3.17
    });
  });

  it("parses NY Fed reference rates, RRP operations, and SOMA summary", () => {
    const rates = parseNyFedReferenceRates({
      refRates: [
        { effectiveDate: "2026-12-14", type: "SOFRAI", percentRate: null, volumeInBillions: null },
        {
          effectiveDate: "2026-12-11",
          type: "SOFR",
          percentRate: 4.13,
          percentPercentile1: 4.09,
          percentPercentile25: 4.1,
          percentPercentile75: 4.18,
          percentPercentile99: 4.22,
          volumeInBillions: 3222
        }
      ]
    });
    expect(rates).toHaveLength(2);
    expect(rates[0]!.percentRate).toBeNull();
    expect(rates[1]!.percentile99).toBe(4.22);

    const rrp = parseNyFedRrpOperations({
      repo: {
        operations: [
          {
            operationDate: "2026-12-11",
            totalAmtSubmitted: null,
            totalAmtAccepted: 376000000,
            note: ""
          }
        ]
      }
    });
    expect(rrp[0]!.totalAcceptedUsd).toBe(376000000);

    const soma = parseNyFedSomaSummary({
      soma: {
        summary: [
          {
            asOfDate: "2026-12-09",
            bills: "594705926700",
            notesbonds: "3595906194600",
            tips: "279614125800",
            frn: "22873047100",
            mbs: "1862286084456.70",
            cmbs: "7304269410.70",
            agencies: "2347000000",
            total: "6365036648067.40"
          }
        ]
      }
    });
    expect(soma[0]!.totalUsd).toBeCloseTo(6365036648067.4, 2);
  });

  it("parses Fiscal Data Debt to the Penny and Avg Interest Rates", () => {
    const debt = parseFiscalDebtResponse({
      data: [
        {
          record_date: "2026-12-10",
          debt_held_public_amt: "33040958290939.96",
          intragov_hold_amt: "7765807296506.30",
          tot_pub_debt_out_amt: "40806765587446.26"
        }
      ]
    });
    expect(debt[0]!.totalDebtUsd).toBeCloseTo(40806765587446.26, 2);

    const avgRates = parseFiscalAvgRatesResponse({
      data: [
        {
          record_date: "2026-11-30",
          security_desc: "Treasury Bills",
          avg_interest_rate_amt: "4.101"
        }
      ]
    });
    expect(avgRates[0]!.avgRatePct).toBe(4.101);
  });
});
