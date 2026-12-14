# Parline

**Parline** is an open-source U.S. Treasury yield curve, breakeven inflation, and dollar funding plumbing workbench powered directly by official U.S. Department of the Treasury and Federal Reserve Bank of New York public feeds.

## Why Parline Exists

Most open-source rate dashboards are either brittle client-side widgets plotting a single series or Python notebooks that omit dollar money-market plumbing. Parline pairs sovereign term-structure analytics (par yields, TIPS real yields, breakeven inflation, bootstrapped zero-coupon spot and 1Y forward curves, and Nelson-Siegel factor fits) with Federal Reserve liquidity telemetry (SOFR percentile dispersion, EFFR/TGCR/BGCR spreads, overnight reverse repo take-up, SOMA balance sheet composition, and Treasury debt cost of carry) inside a relational SQLite store and an editorial web workbench.

No third-party API keys or synthetic metrics are used. Every figure traces back to an official published date and upstream feed.

## Data Sources

- **U.S. Department of the Treasury (`home.treasury.gov`)**: Daily Treasury Par Yield Curve Rates (14 tenors, 1M–30Y) and Daily Treasury Real Yield Curve Rates (TIPS, 5Y–30Y).
- **Federal Reserve Bank of New York (`markets.newyorkfed.org/api`)**: Secured & unsecured reference rates (`SOFR`, `EFFR`, `OBFR`, `TGCR`, `BGCR` including 1st/25th/75th/99th percentiles and transaction volume), Overnight Reverse Repo (ON RRP) operations, and weekly SOMA holdings.
- **U.S. Treasury Fiscal Data (`api.fiscaldata.treasury.gov`)**: _Debt to the Penny_ (public vs. intragovernmental holdings) and monthly _Average Interest Rates on U.S. Treasury Securities_.

## Architecture & Methodology

- [Architecture overview](docs/architecture.md)
- [Quantitative methodology](docs/methodology.md)

## Quick Start

> Requires Node.js `>= 24.0.0` (uses built-in `node:sqlite`).

```bash
npm install
npm test
npm run build
```

Run the API and web workbench in development:

```bash
npm run dev:api
npm run dev:web
```

API documentation is served at `/api/docs` when the API server is running.

## License

[MIT](LICENSE)
