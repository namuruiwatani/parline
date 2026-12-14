import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

async function main() {
  const config = loadConfig();
  const { app, repo, syncService } = await buildApp(config);

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Shutting down Parline API");
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Parline API listening on http://${config.host}:${config.port}`);

  if (!repo.hasAnyData()) {
    app.log.info("Database is empty; starting initial upstream sync in background");
    void syncService.syncAll({ includePreviousYear: true }).then((report) => {
      app.log.info(
        { succeeded: report.succeededCount, failed: report.failedCount },
        "Initial upstream sync completed"
      );
    });
  }
}

main().catch((error) => {
  console.error("Failed to start Parline API:", error);
  process.exit(1);
});
