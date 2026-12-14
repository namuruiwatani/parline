import { CheckCircle2, AlertTriangle, X } from "lucide-react";
import type { SyncRunRecord } from "../types/api";

interface ProvenanceDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly providers: readonly SyncRunRecord[];
  readonly onSync: () => void;
  readonly syncing: boolean;
}

const PROVIDER_LABELS: Record<string, { label: string; endpoint: string }> = {
  treasury_par_curves: {
    label: "U.S. Treasury Daily Par Yield Curve",
    endpoint: "home.treasury.gov · daily_treasury_yield_curve"
  },
  treasury_real_curves: {
    label: "U.S. Treasury Daily TIPS Real Curve",
    endpoint: "home.treasury.gov · daily_treasury_real_yield_curve"
  },
  nyfed_reference_rates: {
    label: "NY Fed Reference Rates (SOFR / EFFR / OBFR / TGCR / BGCR)",
    endpoint: "markets.newyorkfed.org/api/rates"
  },
  nyfed_rrp: {
    label: "NY Fed Overnight Reverse Repo Operations",
    endpoint: "markets.newyorkfed.org/api/rp/reverserepo"
  },
  nyfed_soma: {
    label: "NY Fed SOMA Holdings Summary",
    endpoint: "markets.newyorkfed.org/api/soma/summary.json"
  },
  fiscal_debt: {
    label: "U.S. Treasury Debt to the Penny",
    endpoint: "api.fiscaldata.treasury.gov · debt_to_penny"
  },
  fiscal_avg_rates: {
    label: "U.S. Treasury Average Interest Rates",
    endpoint: "api.fiscaldata.treasury.gov · avg_interest_rates"
  }
};

export function ProvenanceDrawer({
  open,
  onClose,
  providers,
  onSync,
  syncing
}: ProvenanceDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Upstream data provenance"
    >
      <div className="surface-card flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="font-editorial text-2xl">Data Provenance & Feed Status</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Every figure in Parline traces to official U.S. Treasury and NY Fed feeds. Failed
              feeds are never replaced with synthetic placeholders.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            aria-label="Close provenance drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {providers.length === 0 ? (
            <div className="surface-subtle rounded-lg p-4 text-sm text-[var(--text-secondary)]">
              No sync runs recorded yet. Trigger a sync to fetch official feeds.
            </div>
          ) : (
            providers.map((run) => {
              const meta = PROVIDER_LABELS[run.provider];
              const ok = run.status === "ok";
              return (
                <div key={run.provider} className="surface-subtle rounded-lg p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">{meta?.label ?? run.provider}</div>
                      <div className="font-mono-tabular mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {meta?.endpoint ?? run.provider}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                        ok ? "text-[var(--accent-emerald)]" : "text-[var(--accent-crimson)]"
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {ok ? "OK" : "ERROR"}
                    </span>
                  </div>
                  <div className="font-mono-tabular mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>rows upserted: {run.rowsUpserted}</span>
                    <span>finished: {new Date(run.finishedAt).toLocaleString()}</span>
                  </div>
                  {run.errorMessage ? (
                    <div className="font-mono-tabular mt-2 rounded border border-[var(--accent-crimson)]/30 bg-[var(--accent-crimson)]/10 p-2 text-[11px] text-[var(--accent-crimson)]">
                      {run.errorMessage}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-[var(--accent-cobalt)] underline underline-offset-2"
          >
            OpenAPI Documentation (/api/docs)
          </a>
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="rounded-md bg-[var(--text-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-50"
          >
            {syncing ? "Syncing Feeds…" : "Sync Official Feeds"}
          </button>
        </div>
      </div>
    </div>
  );
}
