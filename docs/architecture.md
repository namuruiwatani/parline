# Parline Architecture

## System Overview

Parline separates quantitative term-structure math, upstream official data ingestion, SQLite persistence, HTTP API delivery, and interactive SVG visualization into three workspace units:

1. `packages/analytics` (`@parline/analytics`): Pure, side-effect-free TypeScript fixed-income math library. Computes monotone cubic Hermite interpolation, Nelson-Siegel parametric curve fits, semiannual zero-coupon bootstrapping, 1-year implied forward curves, breakeven inflation, and money-market funding spread diagnostics.
2. `apps/api` (`@parline/api`): Fastify 5 REST + OpenAPI service backed by Node.js built-in `node:sqlite`. Fetches live feeds from the U.S. Department of the Treasury and the Federal Reserve Bank of New York, validates payloads, persists normalized observations with explicit `asOfDate` and provenance metadata, and exposes query endpoints.
3. `apps/web` (`@parline/web`): React + Vite + Tailwind CSS workbench rendering precision SVG visualizations and data tables directly from the API without synthetic placeholder metrics.

## Data Flow

```mermaid
flowchart LR
    T1[home.treasury.gov CSV<br/>Par & TIPS Real Curves] --> SYNC[SyncService<br/>Single-flight lock + retry]
    T2[api.fiscaldata.treasury.gov<br/>Debt to the Penny & Avg Rates] --> SYNC
    F1[markets.newyorkfed.org/api<br/>SOFR / EFFR / RRP / SOMA] --> SYNC
    SYNC --> DB[(SQLite via node:sqlite<br/>Normalized Time Series)]
    DB --> ANALYTICS[@parline/analytics<br/>Spline / NS / Zero / Forward]
    ANALYTICS --> API[Fastify 5 REST + OpenAPI]
    API --> WEB[React + Precision SVG UI]
```

## Storage & Integrity Guarantees

- Every observation stores its official `effective_date` / `record_date` alongside `synced_at` and upstream provider metadata.
- Failed upstream requests never fall back to invented data; `sync_runs` records the failure reason and HTTP status so the API and UI surface exact degraded-state notices.
- All database schema updates are managed via ordered, idempotent migrations in `apps/api/src/db/migrations.ts`.
