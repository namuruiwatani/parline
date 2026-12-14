import { useCallback, useEffect, useState } from "react";
import { Database, Moon, RefreshCw, Sun } from "lucide-react";
import { FiscalTab } from "./components/FiscalTab";
import { FundingTab } from "./components/FundingTab";
import { OverviewStrip } from "./components/OverviewStrip";
import { ProvenanceDrawer } from "./components/ProvenanceDrawer";
import { SpreadsHistoryChart } from "./components/SpreadsHistoryChart";
import { YieldCurveChart } from "./components/YieldCurveChart";
import { parlineApi } from "./lib/api";
import { formatBps, formatPct, shiftIsoDate } from "./lib/format";
import type {
  CurveHistoryResponse,
  CurvesResponse,
  FiscalResponse,
  FundingResponse,
  OverviewResponse
} from "./types/api";

type TabId = "curve" | "spreads" | "funding" | "fiscal";

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("parline-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [activeTab, setActiveTab] = useState<TabId>("curve");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>("");
  const [compareDate, setCompareDate] = useState<string>("");
  const [historyDays, setHistoryDays] = useState<number>(90);

  const [showZero, setShowZero] = useState(true);
  const [showForward, setShowForward] = useState(false);
  const [showNelsonSiegel, setShowNelsonSiegel] = useState(false);
  const [showReal, setShowReal] = useState(true);
  const [showCompare, setShowCompare] = useState(true);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [curves, setCurves] = useState<CurvesResponse | null>(null);
  const [history, setHistory] = useState<CurveHistoryResponse | null>(null);
  const [funding, setFunding] = useState<FundingResponse | null>(null);
  const [fiscal, setFiscal] = useState<FiscalResponse | null>(null);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingTab, setLoadingTab] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    localStorage.setItem("parline-theme", theme);
  }, [theme]);

  const loadCoreData = useCallback(async (dateOverride?: string, compareOverride?: string) => {
    setErrorMessage(null);
    try {
      const ov = await parlineApi.getOverview();
      setOverview(ov);
      if (!ov.hasData) {
        setCurves(null);
        return;
      }
      const curveData = await parlineApi.getCurves({
        ...(dateOverride ? { date: dateOverride } : {}),
        ...(compareOverride ? { compare: compareOverride } : {})
      });
      setCurves(curveData);
      if (!dateOverride && curveData.effectiveDate) {
        setSelectedDate(curveData.effectiveDate);
        if (!compareOverride && curveData.availableDates.length > 5) {
          const oneWeekBack = shiftIsoDate(curveData.effectiveDate, -7);
          setCompareDate(oneWeekBack);
          const withCompare = await parlineApi.getCurves({
            date: curveData.effectiveDate,
            compare: oneWeekBack
          });
          setCurves(withCompare);
        }
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to load market data.");
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    if (!overview?.hasData) return;
    if (activeTab === "curve" && selectedDate) {
      setLoadingTab(true);
      void parlineApi
        .getCurves({
          date: selectedDate,
          ...(showCompare && compareDate ? { compare: compareDate } : {})
        })
        .then(setCurves)
        .catch((err) => setErrorMessage(err instanceof Error ? err.message : String(err)))
        .finally(() => setLoadingTab(false));
    } else if (activeTab === "spreads") {
      setLoadingTab(true);
      void parlineApi
        .getCurveHistory(historyDays)
        .then(setHistory)
        .catch((err) => setErrorMessage(err instanceof Error ? err.message : String(err)))
        .finally(() => setLoadingTab(false));
    } else if (activeTab === "funding") {
      setLoadingTab(true);
      void parlineApi
        .getFunding(60)
        .then(setFunding)
        .catch((err) => setErrorMessage(err instanceof Error ? err.message : String(err)))
        .finally(() => setLoadingTab(false));
    } else if (activeTab === "fiscal") {
      setLoadingTab(true);
      void parlineApi
        .getFiscal(90)
        .then(setFiscal)
        .catch((err) => setErrorMessage(err instanceof Error ? err.message : String(err)))
        .finally(() => setLoadingTab(false));
    }
  }, [activeTab, selectedDate, compareDate, showCompare, historyDays, overview?.hasData]);

  // Keyboard shortcuts: 1-4 switch tabs when not typing inside an input/select
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (event.key === "1") setActiveTab("curve");
      if (event.key === "2") setActiveTab("spreads");
      if (event.key === "3") setActiveTab("funding");
      if (event.key === "4") setActiveTab("fiscal");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setErrorMessage(null);
    try {
      await parlineApi.triggerSync();
      await loadCoreData(selectedDate || undefined, compareDate || undefined);
      if (activeTab === "spreads") setHistory(await parlineApi.getCurveHistory(historyDays));
      if (activeTab === "funding") setFunding(await parlineApi.getFunding(60));
      if (activeTab === "fiscal") setFiscal(await parlineApi.getFiscal(90));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Feed synchronization failed.");
    } finally {
      setSyncing(false);
    }
  };

  const applyComparePreset = (deltaDays: number) => {
    if (!selectedDate) return;
    setShowCompare(true);
    setCompareDate(shiftIsoDate(selectedDate, -deltaDays));
  };

  const providerErrors = overview?.providers.filter((p) => p.status === "error").length ?? 0;

  return (
    <div className="min-h-screen pb-14">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-baseline gap-3">
            <h1 className="font-editorial text-3xl tracking-tight">Parline</h1>
            <span className="hidden text-xs text-[var(--text-secondary)] sm:inline">
              U.S. Treasury Term Structure & Dollar Funding Plumbing
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="surface-subtle inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium hover:opacity-90"
            >
              <Database className="h-3.5 w-3.5" />
              <span className="font-mono-tabular">
                {overview?.providers.length
                  ? providerErrors > 0
                    ? `${providerErrors} Feed Error`
                    : `${overview.providers.length}/${overview.providers.length} Feeds OK`
                  : "Provenance"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Refresh Feeds"}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
              className="surface-subtle rounded-md p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Toggle color theme"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--accent-crimson)]/40 bg-[var(--accent-crimson)]/10 px-4 py-3 text-xs text-[var(--accent-crimson)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {loadingInitial ? (
          <div className="surface-card rounded-lg p-12 text-center text-sm text-[var(--text-muted)]">
            Connecting to Parline SQLite store…
          </div>
        ) : !overview || !overview.hasData ? (
          <div className="surface-card rounded-lg p-12 text-center">
            <h2 className="font-editorial text-2xl">No Official Feed Snapshots Loaded</h2>
            <p className="mx-auto mt-2 max-w-md text-xs text-[var(--text-secondary)]">
              Parline never invents market numbers. Fetch live U.S. Treasury yield curves, TIPS real
              yields, NY Fed SOFR/RRP/SOMA data, and Fiscal Debt records to populate the workbench.
            </p>
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing}
              className="mt-5 inline-flex items-center gap-2 rounded-md bg-[var(--text-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Fetching Official Feeds…" : "Fetch Official Feeds Now"}
            </button>
          </div>
        ) : (
          <>
            <OverviewStrip overview={overview} forward5y5yPct={curves?.forward5y5yPct ?? null} />

            <nav
              aria-label="Workbench sections"
              className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] pb-2"
            >
              {(
                [
                  { id: "curve", label: "1 · Term Structure Lab" },
                  { id: "spreads", label: "2 · Spreads & Breakevens" },
                  { id: "funding", label: "3 · Dollar Funding & Fed Plumbing" },
                  { id: "fiscal", label: "4 · Sovereign Debt & Carry" }
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {activeTab === "curve" && curves ? (
              <div className="space-y-4">
                <div className="surface-card rounded-lg p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-editorial text-2xl">
                        U.S. Treasury Yield Curve ({curves.effectiveDate})
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Monotone Hermite spline over 14 official par maturities with bootstrapped
                        zero-coupon spot, 1Y implied forward, and Nelson-Siegel decomposition.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="flex items-center gap-1.5">
                        <span className="text-[var(--text-muted)]">Curve Date</span>
                        <select
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="surface-subtle font-mono-tabular rounded px-2 py-1 text-xs"
                        >
                          {curves.availableDates.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-center gap-1">
                        {[
                          { label: "-1W", days: 7 },
                          { label: "-1M", days: 30 },
                          { label: "-3M", days: 90 },
                          { label: "-1Y", days: 365 }
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applyComparePreset(preset.days)}
                            className="surface-subtle font-mono-tabular rounded px-2 py-1 text-[11px] hover:opacity-80"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Layer toggle pills */}
                  <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                    {[
                      {
                        label: "Zero Spot",
                        active: showZero,
                        toggle: () => setShowZero((v) => !v),
                        dot: "var(--accent-emerald)"
                      },
                      {
                        label: "1Y Forward",
                        active: showForward,
                        toggle: () => setShowForward((v) => !v),
                        dot: "var(--accent-ochre)"
                      },
                      {
                        label: "Nelson-Siegel Fit",
                        active: showNelsonSiegel,
                        toggle: () => setShowNelsonSiegel((v) => !v),
                        dot: "var(--accent-crimson)"
                      },
                      {
                        label: "TIPS Real",
                        active: showReal,
                        toggle: () => setShowReal((v) => !v),
                        dot: "var(--accent-teal)"
                      },
                      {
                        label: `Compare (${curves.comparison?.effectiveDate ?? compareDate})`,
                        active: showCompare,
                        toggle: () => setShowCompare((v) => !v),
                        dot: "var(--text-muted)"
                      }
                    ].map((pill) => (
                      <button
                        key={pill.label}
                        type="button"
                        onClick={pill.toggle}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                          pill.active
                            ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: pill.dot }}
                        />
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <YieldCurveChart
                    data={curves}
                    showZero={showZero}
                    showForward={showForward}
                    showNelsonSiegel={showNelsonSiegel}
                    showReal={showReal}
                    showCompare={showCompare}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-12">
                  {/* Nelson-Siegel factor breakdown */}
                  {curves.nelsonSiegel ? (
                    <div className="surface-card rounded-lg p-5 lg:col-span-4">
                      <h3 className="font-editorial text-xl">Nelson-Siegel Factors</h3>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Parametric level, slope, and curvature decomposition.
                      </p>
                      <dl className="font-mono-tabular mt-4 space-y-2.5 text-xs">
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <dt className="text-[var(--text-secondary)]">Level (β0)</dt>
                          <dd className="font-semibold">{curves.nelsonSiegel.beta0.toFixed(3)}%</dd>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <dt className="text-[var(--text-secondary)]">Slope (β1)</dt>
                          <dd className="font-semibold">{curves.nelsonSiegel.beta1.toFixed(3)}%</dd>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <dt className="text-[var(--text-secondary)]">Curvature (β2)</dt>
                          <dd className="font-semibold">{curves.nelsonSiegel.beta2.toFixed(3)}%</dd>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <dt className="text-[var(--text-secondary)]">Decay (λ)</dt>
                          <dd className="font-semibold">
                            {curves.nelsonSiegel.lambda.toFixed(3)}y
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[var(--text-secondary)]">Fit RMSE</dt>
                          <dd className="font-semibold">
                            {curves.nelsonSiegel.rmseBps.toFixed(2)} bps
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : null}

                  {/* Tenor blotter table */}
                  <div className="surface-card rounded-lg p-5 lg:col-span-8">
                    <h3 className="font-editorial text-xl">Tenor Blotter</h3>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)] uppercase">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Tenor</th>
                            <th className="py-2 pr-3 text-right font-medium">Nominal Par</th>
                            <th className="py-2 pr-3 text-right font-medium">TIPS Real</th>
                            <th className="py-2 pr-3 text-right font-medium">Breakeven</th>
                            <th className="py-2 pr-3 text-right font-medium">Zero Spot</th>
                            <th className="py-2 text-right font-medium">Δ Compare</th>
                          </tr>
                        </thead>
                        <tbody className="font-mono-tabular divide-y divide-[var(--border-hairline)]">
                          {curves.parPoints.map((p) => {
                            const real = curves.realPoints.find((r) => r.tenor === p.tenor);
                            const be = curves.spreads.breakevens.find((b) => b.tenor === p.tenor);
                            const zero = curves.zeroNodes.find(
                              (z) => Math.abs(z.years - p.years) < 0.05
                            );
                            const diff = curves.comparison?.diffBpsByTenor.find(
                              (d) => d.tenor === p.tenor
                            );
                            return (
                              <tr key={p.tenor}>
                                <td className="py-1.5 pr-3 font-semibold">{p.tenor}</td>
                                <td className="py-1.5 pr-3 text-right">{formatPct(p.ratePct)}</td>
                                <td className="py-1.5 pr-3 text-right text-[var(--accent-teal)]">
                                  {formatPct(real?.ratePct)}
                                </td>
                                <td className="py-1.5 pr-3 text-right">
                                  {formatPct(be?.breakevenPct)}
                                </td>
                                <td className="py-1.5 pr-3 text-right text-[var(--text-secondary)]">
                                  {formatPct(zero?.zeroSpotPct)}
                                </td>
                                <td className="py-1.5 text-right">
                                  {formatBps(diff?.diffBps, true)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "spreads" ? (
              <div className="surface-card rounded-lg p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-editorial text-2xl">
                      Yield Curve Spreads & Inversion Regimes
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      2s10s (cobalt) and 3m10y (ochre) basis-point spreads with inversion shading
                      below 0 bps.
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {[30, 90, 180, 365].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setHistoryDays(days)}
                        className={`font-mono-tabular rounded px-2.5 py-1 text-xs font-medium ${
                          historyDays === days
                            ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                            : "surface-subtle"
                        }`}
                      >
                        {days}D
                      </button>
                    ))}
                  </div>
                </div>
                {loadingTab && !history ? (
                  <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                    Loading spread history…
                  </div>
                ) : history ? (
                  <SpreadsHistoryChart series={history.series} />
                ) : null}
              </div>
            ) : null}

            {activeTab === "funding" ? <FundingTab funding={funding} loading={loadingTab} /> : null}

            {activeTab === "fiscal" ? <FiscalTab fiscal={fiscal} loading={loadingTab} /> : null}
          </>
        )}
      </main>

      <ProvenanceDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        providers={overview?.providers ?? []}
        onSync={() => void handleSync()}
        syncing={syncing}
      />
    </div>
  );
}

export default App;
