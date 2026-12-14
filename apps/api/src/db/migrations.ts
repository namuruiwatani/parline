import type { DatabaseSync } from "node:sqlite";

interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "initial_schema",
    sql: `
      CREATE TABLE IF NOT EXISTS par_yield_curves (
        effective_date TEXT PRIMARY KEY,
        rates_json TEXT NOT NULL,
        synced_at TEXT NOT NULL,
        source TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS real_yield_curves (
        effective_date TEXT PRIMARY KEY,
        rates_json TEXT NOT NULL,
        synced_at TEXT NOT NULL,
        source TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reference_rates (
        effective_date TEXT NOT NULL,
        rate_type TEXT NOT NULL,
        percent_rate REAL,
        percentile_1 REAL,
        percentile_25 REAL,
        percentile_75 REAL,
        percentile_99 REAL,
        volume_billions REAL,
        synced_at TEXT NOT NULL,
        PRIMARY KEY (effective_date, rate_type)
      );

      CREATE INDEX IF NOT EXISTS idx_reference_rates_type_date
        ON reference_rates (rate_type, effective_date DESC);

      CREATE TABLE IF NOT EXISTS rrp_operations (
        operation_date TEXT PRIMARY KEY,
        total_accepted_usd REAL,
        total_submitted_usd REAL,
        note TEXT NOT NULL DEFAULT '',
        synced_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS soma_holdings (
        as_of_date TEXT PRIMARY KEY,
        bills_usd REAL NOT NULL,
        notes_bonds_usd REAL NOT NULL,
        tips_usd REAL NOT NULL,
        frn_usd REAL NOT NULL,
        mbs_usd REAL NOT NULL,
        cmbs_usd REAL NOT NULL,
        agencies_usd REAL NOT NULL,
        total_usd REAL NOT NULL,
        synced_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS treasury_debt (
        record_date TEXT PRIMARY KEY,
        debt_held_public_usd REAL NOT NULL,
        intragov_hold_usd REAL NOT NULL,
        total_debt_usd REAL NOT NULL,
        synced_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS avg_interest_rates (
        record_date TEXT NOT NULL,
        security_desc TEXT NOT NULL,
        avg_rate_pct REAL NOT NULL,
        synced_at TEXT NOT NULL,
        PRIMARY KEY (record_date, security_desc)
      );

      CREATE TABLE IF NOT EXISTS sync_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        status TEXT NOT NULL,
        rows_upserted INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sync_runs_provider_id
        ON sync_runs (provider, id DESC);
    `
  }
];

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const existing = db.prepare("SELECT version FROM schema_migrations").all() as Array<{
    version: number;
  }>;
  const applied = new Set(existing.map((row) => row.version));

  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)"
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
