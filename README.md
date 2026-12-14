# Parline

**Parline** is an open-source U.S. Treasury yield curve, breakeven inflation, and dollar funding plumbing workbench powered directly by official U.S. Department of the Treasury and Federal Reserve Bank of New York public feeds.

## Why Parline Exists

Most open-source rate dashboards are either thin client-side widgets plotting a single series or Python notebooks that omit dollar money-market plumbing. Parline pairs sovereign term-structure analytics with Federal Reserve liquidity telemetry inside a relational SQLite store (`node:sqlite`), a documented Fastify REST API, and an editorial SVG workbench.

No third-party API keys or synthetic market data are used. Every figure traces back to an official published `asOfDate` and upstream feed recorded in `sync_runs`.

## Implemented Capabilities

- **Term Structure Lab (`@parline/analytics` + `Curve Lab`)**:
  - 14 official U.S. Treasury nominal par maturities (`1M`, `1.5M`, `2M`, `3M`, `4M`, `6M`, `1Y`, `2Y`, `3Y`, `5Y`, `7Y`, `10Y`, `20Y`, `30Y`) and 5 TIPS real yields (`5Y`–`30Y`).
  - Fritsch-Carlson monotone piecewise cubic Hermite spline (`pchip`) preventing front-end overshoot.
  - Semiannual discount-factor bootstrapping for zero-coupon spot yields, 1-year implied discrete forward curves, and `5y5y` implied forward rate.
  - 4-parameter Nelson-Siegel decomposition (`β0` level, `β1` slope, `β2` curvature, `λ` decay, and RMSE in bps).
  - Historical date comparison (`-1W`, `-1M`, `-3M`, `-1Y`, or arbitrary date) with per-tenor basis-point twist readout.
- **Spreads & Breakevens Timeline**:
  - Historical `2s10s` and `3m10y` spreads with explicit inversion shading (`< 0 bps`) and regime classification (`inverted`, `flat`, `normal`, `steep`).
  - Matched-date TIPS breakeven inflation across `5Y`, `7Y`, `10Y`, `20Y`, and `30Y`.
- **Dollar Funding & Fed Plumbing**:
  - NY Fed `SOFR`, `EFFR`, `OBFR`, `TGCR`, and `BGCR` reference rates with `SOFR–EFFR` corridor spread, `1st–99th` percentile dispersion band, and daily transaction volume.
  - NY Fed Overnight Reverse Repo (`ON RRP`) facility accepted volume and weekly SOMA holdings composition (`Notes & Bonds`, `MBS/CMBS`, `Bills`, `TIPS/FRN/Agencies`).
- **Sovereign Debt & Cost of Carry**:
  - U.S. Treasury _Debt to the Penny_ (`Held by the Public` vs. `Intragovernmental`) and monthly _Average Interest Rates on U.S. Treasury Securities_.
- **Provenance & Keyboard Navigation**:
  - Built-in Provenance & Feed Status drawer inspecting all 7 upstream feeds, row counts, timestamps, and failure diagnostics.
  - Keyboard shortcuts `1`–`4` switch workbench sections; paper/ink theme toggle persists in `localStorage`.

## Data Sources

| Feed                                           | Source                    | Endpoint / Dataset                                                    |
| ---------------------------------------------- | ------------------------- | --------------------------------------------------------------------- |
| Nominal Par Yield Curve                        | U.S. Treasury             | `home.treasury.gov` (`daily_treasury_yield_curve`)                    |
| TIPS Real Yield Curve                          | U.S. Treasury             | `home.treasury.gov` (`daily_treasury_real_yield_curve`)               |
| Reference Rates (SOFR, EFFR, OBFR, TGCR, BGCR) | NY Fed                    | `markets.newyorkfed.org/api/rates/*`                                  |
| Overnight Reverse Repo (ON RRP)                | NY Fed                    | `markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json`  |
| SOMA Holdings Summary                          | NY Fed                    | `markets.newyorkfed.org/api/soma/summary.json`                        |
| Debt to the Penny                              | U.S. Treasury Fiscal Data | `api.fiscaldata.treasury.gov/.../v2/accounting/od/debt_to_penny`      |
| Average Interest Rates                         | U.S. Treasury Fiscal Data | `api.fiscaldata.treasury.gov/.../v2/accounting/od/avg_interest_rates` |

## API Endpoints

Interactive OpenAPI documentation is served at `GET /api/docs`.

| Method | Path                                             | Description                                                                      |
| ------ | ------------------------------------------------ | -------------------------------------------------------------------------------- |
| `GET`  | `/api/health`                                    | Database readiness and latest per-provider sync status                           |
| `GET`  | `/api/overview`                                  | Latest snapshot across curve spreads, breakevens, funding, RRP, SOMA, and debt   |
| `GET`  | `/api/curves?date=YYYY-MM-DD&compare=YYYY-MM-DD` | Par/real curves, spline, Nelson-Siegel fit, zero/forward bootstrap, and bps diff |
| `GET`  | `/api/curves/history?days=90`                    | Historical `2s10s`, `3m10y`, `10Y` nominal, real, and breakeven series           |
| `GET`  | `/api/funding?days=60`                           | SOFR/EFFR corridor, percentile bands, ON RRP operations, and SOMA holdings       |
| `GET`  | `/api/fiscal?days=90`                            | Debt to the Penny series and monthly average interest rates                      |
| `POST` | `/api/sync`                                      | Single-flight upstream feed refresh (optional `PARLINE_SYNC_TOKEN` bearer auth)  |

## Quick Start

> Requires **Node.js `>= 24.0.0`** (uses built-in `node:sqlite`).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Optionally copy `.env.example` to `.env` if customizing port, database path, or sync token:

   ```bash
   cp .env.example .env
   ```

3. Build and run tests:

   ```bash
   npm run build
   npm test
   ```

4. Start the API and web workbench in development:

   ```bash
   npm run dev:api
   npm run dev:web
   ```

   Open `http://localhost:5173`. On an empty SQLite database, the API server starts an initial background sync automatically, or you can trigger **Refresh Feeds** from the UI.

## Docker

```bash
docker compose up --build
```

The web UI is served at `http://localhost:8080` and proxies `/api/*` to the Fastify API container with persistent SQLite storage on the `parline_data` volume.

## Architecture & Methodology

- [Architecture overview](docs/architecture.md)
- [Quantitative methodology](docs/methodology.md)

## Limitations

- All data depends on public U.S. Treasury and NY Fed publishing schedules; holiday or pre-publication windows can return `null` fields (such as `SOFRAI` before daily release) or stale prior-business-day observations, which Parline surfaces verbatim.
- Semiannual zero-coupon bootstrapping interpolates par rates on a uniform 0.5-year grid using the Fritsch-Carlson monotone spline; it does not adjust for on-the-run vs. off-the-run coupon liquidity or day-count conventions.
- By default, `POST /api/sync` is open for local single-user convenience; set `PARLINE_SYNC_TOKEN` in shared or internet-facing deployments.

## License

[MIT](LICENSE)
