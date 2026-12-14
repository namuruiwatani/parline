import type { DatabaseSync } from "node:sqlite";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { ParlineRepository } from "./db/repository.js";
import { registerApiRoutes } from "./routes/api.js";
import { SyncService } from "./services/sync-service.js";

export interface BuiltApp {
  readonly app: FastifyInstance;
  readonly db: DatabaseSync;
  readonly repo: ParlineRepository;
  readonly syncService: SyncService;
}

export async function buildApp(config: AppConfig): Promise<BuiltApp> {
  const db = openDatabase(config.dbPath);
  const repo = new ParlineRepository(db);
  const syncService = new SyncService(repo, config);

  const app = Fastify({
    logger: {
      level: config.logLevel
    }
  });

  await app.register(cors, {
    origin: config.corsOrigins.length > 0 ? [...config.corsOrigins] : false
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "Parline Fixed-Income & Funding API",
        description:
          "REST API serving U.S. Treasury yield curves, breakeven inflation, Nelson-Siegel fits, bootstrapped forwards, and NY Fed funding plumbing.",
        version: "0.1.0"
      }
    }
  });

  await app.register(swaggerUi, {
    routePrefix: "/api/docs"
  });

  registerApiRoutes(app, { repo, syncService, config });

  app.addHook("onClose", async () => {
    db.close();
  });

  return { app, db, repo, syncService };
}
