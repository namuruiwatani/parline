import { formatBillions, formatBps, formatPct, formatUsdCompact } from "../lib/format";
import type { FundingResponse } from "../types/api";
import { FundingCorridorChart } from "./FundingCorridorChart";

interface FundingTabProps {
  readonly funding: FundingResponse | null;
  readonly loading: boolean;
}

export function FundingTab({ funding, loading }: FundingTabProps) {
  if (loading && !funding) {
    return (
      <div className="surface-card rounded-lg p-8 text-center text-sm text-[var(--text-muted)]">
        Loading NY Fed reference rates, ON RRP, and SOMA holdings…
      </div>
    );
  }

  if (!funding || funding.latestRates.length === 0) {
    return (
      <div className="surface-card rounded-lg p-8 text-center text-sm text-[var(--text-muted)]">
        No NY Fed funding observations stored yet. Sync feeds to populate SOFR, EFFR, RRP, and SOMA.
      </div>
    );
  }

  const latestSoma = funding.somaHistory.at(-1) ?? null;
  const maxRrp = Math.max(...funding.rrpHistory.map((r) => r.totalAcceptedUsd ?? 0), 1);

  const somaSegments = latestSoma
    ? [
        { label: "Notes & Bonds", value: latestSoma.notesBondsUsd, color: "var(--accent-cobalt)" },
        {
          label: "MBS / CMBS",
          value: latestSoma.mbsUsd + latestSoma.cmbsUsd,
          color: "var(--accent-ochre)"
        },
        { label: "Bills", value: latestSoma.billsUsd, color: "var(--accent-teal)" },
        {
          label: "TIPS / FRN / Agencies",
          value: latestSoma.tipsUsd + latestSoma.frnUsd + latestSoma.agenciesUsd,
          color: "var(--text-muted)"
        }
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-lg p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-editorial text-xl">SOFR Dispersion Corridor vs. EFFR</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Shaded band shows 1st–99th percentile repo rate dispersion; solid line is SOFR median;
              dashed line is Effective Federal Funds Rate.
            </p>
          </div>
          <div className="font-mono-tabular flex flex-wrap items-center gap-4 text-xs">
            <span>
              SOFR–EFFR: <strong>{formatBps(funding.corridor.sofrEffrSpreadBps, true)}</strong>
            </span>
            <span>
              99th–1st Dispersion: <strong>{formatBps(funding.corridor.sofrDispersionBps)}</strong>
            </span>
            <span>
              IQR (75th–25th): <strong>{formatBps(funding.corridor.sofrIqrBps)}</strong>
            </span>
          </div>
        </div>
        <FundingCorridorChart rateHistory={funding.rateHistory} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="surface-card rounded-lg p-5 lg:col-span-7">
          <h3 className="font-editorial text-xl">NY Fed Reference Rate Blotter</h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Latest published secured and unsecured money-market benchmarks.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)] uppercase">
                <tr>
                  <th className="py-2 pr-3 font-medium">Rate</th>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 text-right font-medium">Fix</th>
                  <th className="py-2 pr-3 text-right font-medium">1st / 99th</th>
                  <th className="py-2 text-right font-medium">Volume</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular divide-y divide-[var(--border-hairline)]">
                {funding.latestRates.map((r) => (
                  <tr key={r.type}>
                    <td className="py-2 pr-3 font-semibold">{r.type}</td>
                    <td className="py-2 pr-3 text-[var(--text-secondary)]">{r.effectiveDate}</td>
                    <td className="py-2 pr-3 text-right">{formatPct(r.percentRate)}</td>
                    <td className="py-2 pr-3 text-right text-[var(--text-secondary)]">
                      {r.percentile1 !== null && r.percentile99 !== null
                        ? `${r.percentile1.toFixed(2)} – ${r.percentile99.toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="py-2 text-right">{formatBillions(r.volumeInBillions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {latestSoma ? (
            <div className="surface-card rounded-lg p-5">
              <div className="flex items-baseline justify-between">
                <h3 className="font-editorial text-xl">SOMA Asset Composition</h3>
                <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                  as of {latestSoma.asOfDate}
                </span>
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-semibold">
                {formatUsdCompact(latestSoma.totalUsd)}
              </div>
              <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                {somaSegments.map((seg) => (
                  <div
                    key={seg.label}
                    title={`${seg.label}: ${formatUsdCompact(seg.value)}`}
                    style={{
                      width: `${(seg.value / Math.max(latestSoma.totalUsd, 1)) * 100}%`,
                      backgroundColor: seg.color
                    }}
                  />
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                {somaSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.label}
                    </span>
                    <span className="font-mono-tabular font-medium">
                      {formatUsdCompact(seg.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="surface-card rounded-lg p-5">
            <h3 className="font-editorial text-xl">Recent ON RRP Take-Up</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Daily accepted overnight reverse repo liquidity facility volume.
            </p>
            <div className="mt-3 space-y-2">
              {[...funding.rrpHistory]
                .reverse()
                .slice(0, 7)
                .map((op) => {
                  const pct =
                    op.totalAcceptedUsd !== null
                      ? Math.max((op.totalAcceptedUsd / maxRrp) * 100, 2)
                      : 0;
                  return (
                    <div key={op.operationDate} className="flex items-center gap-3 text-xs">
                      <span className="font-mono-tabular w-24 shrink-0 text-[var(--text-muted)]">
                        {op.operationDate}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-teal)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-tabular w-20 shrink-0 text-right font-medium">
                        {formatUsdCompact(op.totalAcceptedUsd)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
