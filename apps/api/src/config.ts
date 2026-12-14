import path from "node:path";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default("127.0.0.1"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  PARLINE_DB_PATH: z.string().min(1).default("./data/parline.db"),
  PARLINE_SYNC_TOKEN: z.string().optional(),
  PARLINE_CORS_ORIGIN: z.string().default("http://localhost:5173"),
  PARLINE_HTTP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  PARLINE_USER_AGENT: z
    .string()
    .min(1)
    .default("parline/0.1.0 (https://github.com/namuruiwatani/parline)")
});

export interface AppConfig {
  readonly port: number;
  readonly host: string;
  readonly logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  readonly dbPath: string;
  readonly syncToken: string | null;
  readonly corsOrigins: readonly string[];
  readonly httpTimeoutMs: number;
  readonly userAgent: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const resolvedDbPath =
    parsed.PARLINE_DB_PATH === ":memory:"
      ? ":memory:"
      : path.resolve(process.cwd(), parsed.PARLINE_DB_PATH);

  const corsOrigins = parsed.PARLINE_CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    port: parsed.PORT,
    host: parsed.HOST,
    logLevel: parsed.LOG_LEVEL,
    dbPath: resolvedDbPath,
    syncToken:
      parsed.PARLINE_SYNC_TOKEN && parsed.PARLINE_SYNC_TOKEN.trim().length > 0
        ? parsed.PARLINE_SYNC_TOKEN.trim()
        : null,
    corsOrigins,
    httpTimeoutMs: parsed.PARLINE_HTTP_TIMEOUT_MS,
    userAgent: parsed.PARLINE_USER_AGENT
  };
}
