import { formatBps, formatBillions, formatPct, formatUsdCompact } from "../lib/format";
import type { OverviewResponse } from "../types/api";

interface OverviewStripProps {
  readonly overview: OverviewResponse;
  readonly forward5y5yPct: number | null;
}

const REGIME_STYLES: Record<string, { label: string; color: string }> = {
  inverted: {
    label: "Inverted",
    color: "text-[var(--accent-crimson)] border-[var(--accent-crimson)]"
  },
  flat: { label: "Flat", color: "text-[var(--accent-ochre)] border-[var(--accent-ochre)]" },
  normal: { label: "Normal", color: "text-[var(--accent-emerald)] border-[var(--accent-emerald)]" },
  steep: { label: "Steep", color: "text-[var(--accent-cobalt)] border-[var(--accent-cobalt)]" }
};

export function OverviewStrip({ overview, forward5y5yPct }: OverviewStripProps) {
  const curve = overview.curve;
  const spreads = curve?.spreads ?? null;
  const be10 = spreads?.breakevens.find((b) => b.tenor === "10Y");
  const regimeInfo = spreads?.regime ? REGIME_STYLES[spreads.regime] : null;
  const corridor = overview.funding.corridor;

  return (
    <section aria-label="Market key indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-6">
      <div className="surface-card rounded-lg p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            10Y Par / 2s10s
          </span>
          {regimeInfo ? (
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${regimeInfo.color}`}
            >
              {regimeInfo.label}
            </span>
          ) : null}
        </div>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold">{formatPct(curve?.yield10Y)}</span>
          <span className="text-xs text-[var(--text-secondary)]">
            {formatBps(spreads?.spread2s10sBps, true)}
          </span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          as of {curve?.effectiveDate ?? "—"}
        </div>
      </div>

      <div className="surface-card rounded-lg p-3.5">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          3m10y / 5y5y Fwd
        </span>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold">{formatBps(spreads?.spread3m10yBps, true)}</span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          5y5y implied {formatPct(forward5y5yPct)}
        </div>
      </div>

      <div className="surface-card rounded-lg p-3.5">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          10Y Breakeven
        </span>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold text-[var(--accent-teal)]">
            {formatPct(be10?.breakevenPct)}
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            TIPS {formatPct(be10?.realPct)}
          </span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          as of {curve?.realEffectiveDate ?? "—"}
        </div>
      </div>

      <div className="surface-card rounded-lg p-3.5">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          SOFR / Dispersion
        </span>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold text-[var(--accent-cobalt)]">
            {formatPct(corridor.sofrPct)}
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            {formatBps(corridor.sofrDispersionBps)}
          </span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          vol {formatBillions(corridor.sofrVolumeBillions)} · {overview.funding.asOfDate ?? "—"}
        </div>
      </div>

      <div className="surface-card rounded-lg p-3.5">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          ON RRP / SOMA
        </span>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold">
            {formatUsdCompact(overview.rrpLatest?.totalAcceptedUsd)}
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            {formatUsdCompact(overview.somaLatest?.totalUsd)}
          </span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          RRP {overview.rrpLatest?.operationDate ?? "—"}
        </div>
      </div>

      <div className="surface-card rounded-lg p-3.5">
        <span className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Public Debt
        </span>
        <div className="font-mono-tabular mt-1.5 flex items-baseline gap-2">
          <span className="text-xl font-semibold">
            {formatUsdCompact(overview.debtLatest?.debtHeldPublicUsd)}
          </span>
        </div>
        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--text-muted)]">
          total {formatUsdCompact(overview.debtLatest?.totalDebtUsd)} ·{" "}
          {overview.debtLatest?.recordDate ?? "—"}
        </div>
      </div>
    </section>
  );
}
