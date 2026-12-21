import dotenv from "dotenv";
import express from "express";
import cron from "node-cron";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(here, ".env.local") });
dotenv.config({ path: resolve(here, ".env") });
const databaseUrl = process.env.TURSO_DATABASE_URL || "file:./data/local.db";
if (databaseUrl.startsWith("file:")) {
  const absolutePath = resolve(here, databaseUrl.slice(5));
  await mkdir(dirname(absolutePath), { recursive: true });
  process.env.TURSO_DATABASE_URL = `file:${absolutePath}`;
}

const app = express();
app.use(express.json({ limit: "1mb" }));
const routes = {
  "GET /api/health": "./api/health.js",
  "GET /api/status": "./api/status.js",
  "PUT /api/config": "./api/config.js",
  "PUT /api/funds": "./api/funds.js",
  "PUT /api/deployment": "./api/deployment.js",
  "POST /api/market-value": "./api/market-value.js",
  "POST /api/cycle": "./api/cycle.js",
  "GET /api/history": "./api/history.js",
  "POST /api/test-alert": "./api/test-alert.js",
  "POST /api/check-now": "./api/check-now.js",
  "GET /api/cron/check": "./api/cron/check.js",
  "POST /api/cron/check": "./api/cron/check.js"
};
for (const [key, file] of Object.entries(routes)) {
  const [method, route] = key.split(" ");
  const { default: handler } = await import(pathToFileURL(resolve(here, file)).href);
  app[method.toLowerCase()](route, async (req, res) => {
    try { await handler(req, res); }
    catch (error) {
      console.error(`Error handling ${key}:`, error);
      if (!res.headersSent) res.status(500).json({ error: error.message || "Internal server error" });
    }
  });
}
app.use(express.static(here, { index: "index.html" }));
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`Dashboard: http://localhost:${port}`);
  console.log(`Database: ${process.env.TURSO_DATABASE_URL}`);
});
if (process.env.ENABLE_SCHEDULER === "true") {
  const expression = process.env.LOCAL_CHECK_CRON || "*/30 * * * *";
  if (!cron.validate(expression)) throw new Error(`Invalid LOCAL_CHECK_CRON: ${expression}`);
  cron.schedule(expression, async () => {
    console.log(`[${new Date().toISOString()}] Scheduled market check`);
    try {
      const { runMarketCheck } = await import("./api/_lib.js");
      console.log(JSON.stringify(await runMarketCheck()));
    } catch (error) { console.error("Scheduled market check failed:", error); }
  });
  console.log(`Local scheduler enabled: ${expression}`);
} else console.log("Scheduler disabled; set ENABLE_SCHEDULER=true when ready.");
process.on("SIGINT", () => server.close(() => process.exit(0)));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
