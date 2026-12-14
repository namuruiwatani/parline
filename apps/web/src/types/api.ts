export interface SyncRunRecord {
  readonly id: number;
  readonly provider: string;
  readonly status: "ok" | "error" | string;
  readonly rowsUpserted: number;
  readonly errorMessage: string | null;
  readonly startedAt: string;
  readonly finishedAt: string;
}

export interface BreakevenPoint {
  readonly tenor: string;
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
  readonly regime: "inverted" | "flat" | "normal" | "steep" | null;
  readonly breakevens: readonly BreakevenPoint[];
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

export interface OverviewResponse {
  readonly hasData: boolean;
  readonly curve: {
    readonly effectiveDate: string;
    readonly realEffectiveDate: string | null;
    readonly yield2Y: number | null;
    readonly yield10Y: number | null;
    readonly yield30Y: number | null;
    readonly spreads: CurveSpreadSummary | null;
  } | null;
  readonly funding: {
    readonly asOfDate: string | null;
    readonly corridor: FundingCorridorSummary;
  };
  readonly rrpLatest: {
    readonly operationDate: string;
    readonly totalAcceptedUsd: number | null;
    readonly totalSubmittedUsd: number | null;
    readonly note: string;
  } | null;
  readonly somaLatest: {
    readonly asOfDate: string;
    readonly billsUsd: number;
    readonly notesBondsUsd: number;
    readonly tipsUsd: number;
    readonly frnUsd: number;
    readonly mbsUsd: number;
    readonly cmbsUsd: number;
    readonly agenciesUsd: number;
    readonly totalUsd: number;
  } | null;
  readonly debtLatest: {
    readonly recordDate: string;
    readonly debtHeldPublicUsd: number;
    readonly intragovHoldUsd: number;
    readonly totalDebtUsd: number;
  } | null;
  readonly providers: readonly SyncRunRecord[];
}

export interface CurvePoint {
  readonly tenor: string;
  readonly years: number;
  readonly ratePct: number;
}

export interface CurvesResponse {
  readonly effectiveDate: string;
  readonly syncedAt: string;
  readonly source: string;
  readonly realEffectiveDate: string | null;
  readonly parPoints: readonly CurvePoint[];
  readonly realPoints: readonly CurvePoint[];
  readonly splineSamples: ReadonlyArray<{ readonly years: number; readonly ratePct: number }>;
  readonly nelsonSiegel: {
    readonly beta0: number;
    readonly beta1: number;
    readonly beta2: number;
    readonly lambda: number;
    readonly rmseBps: number;
    readonly fittedPoints: ReadonlyArray<{
      readonly tenor: string;
      readonly years: number;
      readonly observedPct: number;
      readonly fittedPct: number;
      readonly residualBps: number;
    }>;
  } | null;
  readonly zeroNodes: ReadonlyArray<{
    readonly years: number;
    readonly parYieldPct: number;
    readonly discountFactor: number;
    readonly zeroSpotPct: number;
  }>;
  readonly oneYearForwards: ReadonlyArray<{
    readonly startYear: number;
    readonly endYear: number;
    readonly label: string;
    readonly forwardRatePct: number;
  }>;
  readonly forward5y5yPct: number | null;
  readonly spreads: CurveSpreadSummary;
  readonly comparison: {
    readonly effectiveDate: string;
    readonly parPoints: readonly CurvePoint[];
    readonly diffBpsByTenor: ReadonlyArray<{
      readonly tenor: string;
      readonly years: number;
      readonly currentPct: number;
      readonly comparePct: number;
      readonly diffBps: number;
    }>;
  } | null;
  readonly availableDates: readonly string[];
}

export interface CurveHistoryPoint {
  readonly effectiveDate: string;
  readonly yield3M: number | null;
  readonly yield2Y: number | null;
  readonly yield10Y: number | null;
  readonly yield30Y: number | null;
  readonly real10Y: number | null;
  readonly breakeven10Y: number | null;
  readonly spread2s10sBps: number | null;
  readonly spread3m10yBps: number | null;
  readonly regime: string | null;
}

export interface CurveHistoryResponse {
  readonly days: number;
  readonly series: readonly CurveHistoryPoint[];
}

export interface FundingResponse {
  readonly days: number;
  readonly latestRates: ReadonlyArray<{
    readonly effectiveDate: string;
    readonly type: string;
    readonly percentRate: number | null;
    readonly percentile1: number | null;
    readonly percentile25: number | null;
    readonly percentile75: number | null;
    readonly percentile99: number | null;
    readonly volumeInBillions: number | null;
  }>;
  readonly corridor: FundingCorridorSummary;
  readonly rateHistory: ReadonlyArray<{
    readonly effectiveDate: string;
    readonly sofrPct: number | null;
    readonly sofrP1: number | null;
    readonly sofrP25: number | null;
    readonly sofrP75: number | null;
    readonly sofrP99: number | null;
    readonly sofrVolumeBillions: number | null;
    readonly effrPct: number | null;
    readonly effrVolumeBillions: number | null;
    readonly sofrEffrSpreadBps: number | null;
    readonly dispersionBps: number | null;
  }>;
  readonly rrpHistory: ReadonlyArray<{
    readonly operationDate: string;
    readonly totalAcceptedUsd: number | null;
    readonly totalSubmittedUsd: number | null;
    readonly note: string;
  }>;
  readonly somaHistory: ReadonlyArray<{
    readonly asOfDate: string;
    readonly billsUsd: number;
    readonly notesBondsUsd: number;
    readonly tipsUsd: number;
    readonly frnUsd: number;
    readonly mbsUsd: number;
    readonly cmbsUsd: number;
    readonly agenciesUsd: number;
    readonly totalUsd: number;
  }>;
}

export interface FiscalResponse {
  readonly days: number;
  readonly debtHistory: ReadonlyArray<{
    readonly recordDate: string;
    readonly debtHeldPublicUsd: number;
    readonly intragovHoldUsd: number;
    readonly totalDebtUsd: number;
  }>;
  readonly avgInterestRates: ReadonlyArray<{
    readonly recordDate: string;
    readonly securityDesc: string;
    readonly avgRatePct: number;
  }>;
}

export interface SyncReport {
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly succeededCount: number;
  readonly failedCount: number;
  readonly outcomes: ReadonlyArray<{
    readonly provider: string;
    readonly status: "ok" | "error";
    readonly rowsUpserted: number;
    readonly errorMessage: string | null;
    readonly durationMs: number;
  }>;
}
