import { formatPct, formatUsdCompact } from "../lib/format";
import type { FiscalResponse } from "../types/api";

interface FiscalTabProps {
  readonly fiscal: FiscalResponse | null;
  readonly loading: boolean;
}

export function FiscalTab({ fiscal, loading }: FiscalTabProps) {
  if (loading && !fiscal) {
    return (
      <div className="surface-card rounded-lg p-8 text-center text-sm text-[var(--text-muted)]">
        Loading Treasury fiscal & debt telemetry…
      </div>
    );
  }

  if (!fiscal || (fiscal.debtHistory.length === 0 && fiscal.avgInterestRates.length === 0)) {
    return (
      <div className="surface-card rounded-lg p-8 text-center text-sm text-[var(--text-muted)]">
        No fiscal data stored yet. Trigger a sync to fetch Debt to the Penny and Average Interest
        Rates.
      </div>
    );
  }

  const latestDebt = fiscal.debtHistory.at(-1) ?? null;
  const earliestDebt = fiscal.debtHistory[0] ?? null;
  const debtDelta =
    latestDebt && earliestDebt ? latestDebt.totalDebtUsd - earliestDebt.totalDebtUsd : null;

  const maxAvgRate = Math.max(...fiscal.avgInterestRates.map((r) => r.avgRatePct), 1);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="surface-card rounded-lg p-5 lg:col-span-5">
        <h3 className="font-editorial text-xl">Debt to the Penny</h3>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          U.S. Treasury daily public vs. intragovernmental debt obligations.
        </p>

        {latestDebt ? (
          <div className="mt-4 space-y-3">
            <div className="surface-subtle rounded-lg p-3.5">
              <div className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Total Public Debt Outstanding ({latestDebt.recordDate})
              </div>
              <div className="font-mono-tabular mt-1 text-2xl font-semibold">
                {formatUsdCompact(latestDebt.totalDebtUsd)}
              </div>
              {debtDelta !== null && earliestDebt ? (
                <div className="font-mono-tabular mt-1 text-xs text-[var(--text-secondary)]">
                  {debtDelta >= 0 ? "+" : ""}
                  {formatUsdCompact(debtDelta)} since {earliestDebt.recordDate}
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="surface-subtle rounded-lg p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Held by the Public</div>
                <div className="font-mono-tabular mt-1 text-base font-semibold text-[var(--accent-cobalt)]">
                  {formatUsdCompact(latestDebt.debtHeldPublicUsd)}
                </div>
                <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {((latestDebt.debtHeldPublicUsd / latestDebt.totalDebtUsd) * 100).toFixed(1)}% of
                  total
                </div>
              </div>
              <div className="surface-subtle rounded-lg p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Intragovernmental</div>
                <div className="font-mono-tabular mt-1 text-base font-semibold text-[var(--accent-ochre)]">
                  {formatUsdCompact(latestDebt.intragovHoldUsd)}
                </div>
                <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {((latestDebt.intragovHoldUsd / latestDebt.totalDebtUsd) * 100).toFixed(1)}% of
                  total
                </div>
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded border border-[var(--border-hairline)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[11px] text-[var(--text-muted)] uppercase">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 text-right font-medium">Public</th>
                    <th className="px-3 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="font-mono-tabular divide-y divide-[var(--border-hairline)]">
                  {[...fiscal.debtHistory]
                    .reverse()
                    .slice(0, 15)
                    .map((row) => (
                      <tr key={row.recordDate}>
                        <td className="px-3 py-1.5">{row.recordDate}</td>
                        <td className="px-3 py-1.5 text-right">
                          {formatUsdCompact(row.debtHeldPublicUsd)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-medium">
                          {formatUsdCompact(row.totalDebtUsd)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>

      <div className="surface-card rounded-lg p-5 lg:col-span-7">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h3 className="font-editorial text-xl">Weighted Average Cost of Federal Debt</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Monthly effective interest rate by Treasury security class.
            </p>
          </div>
          {fiscal.avgInterestRates[0] ? (
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              as of {fiscal.avgInterestRates[0].recordDate}
            </span>
          ) : null}
        </div>

        <div className="mt-4 space-y-2.5">
          {fiscal.avgInterestRates.map((item) => {
            const pctWidth = Math.min(Math.max((item.avgRatePct / maxAvgRate) * 100, 3), 100);
            return (
              <div key={item.securityDesc} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{item.securityDesc}</span>
                  <span className="font-mono-tabular font-semibold">
                    {formatPct(item.avgRatePct, 3)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-cobalt)]"
                    style={{ width: `${pctWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
