import { createClient } from "@libsql/client";

export const THRESHOLDS = [
  { threshold: -10, tranchePct: 10 },
  { threshold: -15, tranchePct: 15 },
  { threshold: -20, tranchePct: 20 },
  { threshold: -25, tranchePct: 20 },
  { threshold: -30, tranchePct: 20 },
  { threshold: -35, tranchePct: 15 }
];

let client;
let schemaPromise;

export function db() {
  if (!process.env.TURSO_DATABASE_URL) {
    throw new Error("TURSO_DATABASE_URL is missing. Connect Turso to this Vercel project.");
  }
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN
    });
  }
  return client;
}

export async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const c = db();
      await c.batch([
        `CREATE TABLE IF NOT EXISTS app_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          reserve_amount REAL NOT NULL DEFAULT 0,
          reference_peak REAL NOT NULL DEFAULT 0,
          current_value REAL NOT NULL DEFAULT 0,
          reference_basis TEXT NOT NULL DEFAULT 'NIFTY 500 TRI',
          cycle_label TEXT NOT NULL DEFAULT '',
          cycle_id INTEGER NOT NULL DEFAULT 1,
          crash_allocations TEXT NOT NULL DEFAULT '[]',
          last_check_at TEXT,
          last_check_status TEXT,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS trigger_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cycle_id INTEGER NOT NULL,
          cycle_label TEXT NOT NULL,
          reference_basis TEXT NOT NULL DEFAULT 'NIFTY 500 TRI',
          threshold_pct INTEGER NOT NULL,
          tranche_pct REAL NOT NULL,
          reference_peak REAL NOT NULL,
          current_value REAL NOT NULL,
          drawdown_pct REAL NOT NULL,
          tranche_amount REAL NOT NULL,
          detected_at TEXT NOT NULL,
          whatsapp_status TEXT NOT NULL DEFAULT 'pending',
          whatsapp_message_id TEXT,
          whatsapp_error TEXT,
          decision TEXT,
          UNIQUE(cycle_id, threshold_pct)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_trigger_history_detected
          ON trigger_history(detected_at DESC)`,
        `CREATE TABLE IF NOT EXISTS planner_preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          monthly_amount REAL NOT NULL DEFAULT 0,
          plan_month TEXT NOT NULL DEFAULT '',
          initialized INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS funds (
          name TEXT PRIMARY KEY COLLATE NOCASE,
          position INTEGER NOT NULL,
          monthly_pct REAL NOT NULL DEFAULT 0 CHECK (monthly_pct >= 0 AND monthly_pct <= 100),
          crash_pct REAL NOT NULL DEFAULT 0 CHECK (crash_pct >= 0 AND crash_pct <= 100),
          note TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TEXT NOT NULL
        )`,
        `INSERT OR IGNORE INTO app_settings
          (id, reserve_amount, reference_peak, current_value, cycle_label, cycle_id,
           crash_allocations, updated_at)
          VALUES (1, 0, 0, 0, '', 1, ?, ?)`,
        `INSERT OR IGNORE INTO planner_preferences (id, updated_at) VALUES (1, ?)`,
        `CREATE TABLE IF NOT EXISTS tranche_deployments (
          cycle_id INTEGER NOT NULL,
          threshold_pct INTEGER NOT NULL,
          deployed INTEGER NOT NULL DEFAULT 1 CHECK (deployed IN (0, 1)),
          deployed_at TEXT NOT NULL,
          PRIMARY KEY (cycle_id, threshold_pct)
        )`
      ].map((sql, i) => {
        if (i === 6) return { sql, args: [JSON.stringify([]), new Date().toISOString()] };
        if (i === 7) return { sql, args: [new Date().toISOString()] };
        return { sql };
      }), "write");

      const settingsColumns = await c.execute("PRAGMA table_info(app_settings)");
      if (!settingsColumns.rows.some(column => column.name === "reference_basis")) {
        await c.execute(`ALTER TABLE app_settings
          ADD COLUMN reference_basis TEXT NOT NULL DEFAULT 'NIFTY 500 TRI'`);
      }
      const historyColumns = await c.execute("PRAGMA table_info(trigger_history)");
      if (!historyColumns.rows.some(column => column.name === "reference_basis")) {
        await c.execute(`ALTER TABLE trigger_history
          ADD COLUMN reference_basis TEXT NOT NULL DEFAULT 'NIFTY 500 TRI'`);
      }

      const migration = await c.execute({
        sql: "SELECT 1 FROM schema_migrations WHERE version = ?",
        args: ["normalized-funds-v1"]
      });
      if (migration.rows.length) return;

      const legacyTable = await c.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'planner_settings'"
      );
      let legacy = null;
      if (legacyTable.rows.length) {
        const result = await c.execute("SELECT * FROM planner_settings WHERE id = 1");
        legacy = result.rows[0] || null;
      }

      const parseLegacy = (value, fallback) => {
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed : fallback;
        } catch {
          return fallback;
        }
      };
      const oldMonthly = parseLegacy(legacy?.monthly_allocations, []);
      const oldCrash = parseLegacy(legacy?.planner_crash_allocations, []);
      const oldNames = parseLegacy(legacy?.fund_names, []);
      const names = [...new Set([
        ...oldNames,
        ...oldMonthly.map(fund => fund.name),
        ...oldCrash.map(fund => fund.name)
      ].filter(name => typeof name === "string" && name.trim()).map(name => name.trim()))];
      const monthlyByName = new Map(oldMonthly.map(fund => [fund.name.toLocaleLowerCase(), Number(fund.pct) || 0]));
      const crashByName = new Map(oldCrash.map(fund => [fund.name.toLocaleLowerCase(), Number(fund.pct) || 0]));
      const now = new Date().toISOString();
      const statements = [{ sql: "DELETE FROM funds" }];
      names.forEach((name, position) => statements.push({
        sql: `INSERT INTO funds (name, position, monthly_pct, crash_pct, note, updated_at)
          VALUES (?, ?, ?, ?, '', ?)`,
        args: [
          name,
          position,
          monthlyByName.get(name.toLocaleLowerCase()) ?? 0,
          crashByName.get(name.toLocaleLowerCase()) ?? 0,
          now
        ]
      }));
      if (legacy) {
        statements.push({
          sql: `UPDATE planner_preferences SET monthly_amount = ?, plan_month = ?,
            initialized = ?, updated_at = ? WHERE id = 1`,
          args: [
            Number.isFinite(Number(legacy.monthly_amount)) ? Number(legacy.monthly_amount) : 0,
            String(legacy.plan_month || ""),
            Number(legacy.initialized) ? 1 : 0,
            now
          ]
        });
      }
      if (legacyTable.rows.length) {
        statements.push({ sql: "DROP TABLE planner_settings" });
      }
      statements.push({ sql: "UPDATE app_settings SET crash_allocations = '[]' WHERE id = 1" });
      statements.push({
        sql: "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
        args: ["normalized-funds-v1", now]
      });
      await c.batch(statements, "write");
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

export function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (!raw) return {};
  try { return JSON.parse(raw); }
  catch { throw new Error("Request body must be valid JSON."); }
}

export function requireApiKey(req) {
  const expected = process.env.DASHBOARD_API_KEY || "";
  if (!expected) throw Object.assign(new Error("DASHBOARD_API_KEY is not configured."), { statusCode: 503 });
  const supplied = req.headers["x-api-key"] || "";
  if (supplied !== expected) throw Object.assign(new Error("Invalid dashboard access key."), { statusCode: 401 });
}

export async function getSettings() {
  await ensureSchema();
  const [result, plannerResult, fundsResult, deploymentResult] = await Promise.all([
    db().execute("SELECT * FROM app_settings WHERE id = 1"),
    db().execute("SELECT * FROM planner_preferences WHERE id = 1"),
    db().execute("SELECT name, monthly_pct, crash_pct, note FROM funds ORDER BY position, name"),
    db().execute(`SELECT threshold_pct FROM tranche_deployments
      WHERE cycle_id = (SELECT cycle_id FROM app_settings WHERE id = 1) AND deployed = 1`)
  ]);
  const row = result.rows[0];
  const planner = plannerResult.rows[0];
  if (!row) throw new Error("Application settings row is missing.");
  if (!planner) throw new Error("Planner preferences row is missing.");
  const funds = fundsResult.rows.map(fund => ({
    name: fund.name,
    monthly_pct: Number(fund.monthly_pct),
    crash_pct: Number(fund.crash_pct),
    note: fund.note
  }));
  return {
    reserve_amount: Number(row.reserve_amount),
    reference_peak: Number(row.reference_peak),
    current_value: Number(row.current_value),
    reference_basis: row.reference_basis || "NIFTY 500 TRI",
    cycle_label: row.cycle_label,
    cycle_id: Number(row.cycle_id),
    deployed_tranches: deploymentResult.rows.map(item => Number(item.threshold_pct)),
    crash_allocations: funds.map(fund => ({ name: fund.name, pct: fund.crash_pct })),
    funds,
    fund_names: funds.map(fund => fund.name),
    monthly_allocations: funds.map(fund => ({ name: fund.name, pct: fund.monthly_pct })),
    planner_crash_allocations: funds.map(fund => ({ name: fund.name, pct: fund.crash_pct })),
    monthly_amount: Number(planner.monthly_amount),
    plan_month: planner.plan_month,
    planner_initialized: Boolean(Number(planner.initialized)),
    planner_updated_at: planner.updated_at,
    last_check_at: row.last_check_at,
    last_check_status: row.last_check_status,
    updated_at: row.updated_at
  };
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch, updated_at: new Date().toISOString() };
  await db().execute({
    sql: `UPDATE app_settings SET reserve_amount = ?, reference_peak = ?, current_value = ?,
      reference_basis = ?, cycle_label = ?, cycle_id = ?, last_check_at = ?,
      last_check_status = ?, updated_at = ? WHERE id = 1`,
    args: [
      next.reserve_amount, next.reference_peak, next.current_value, next.reference_basis,
      next.cycle_label, next.cycle_id, next.last_check_at,
      next.last_check_status, next.updated_at
    ]
  });
  if (["monthly_amount", "plan_month"].some(key => Object.prototype.hasOwnProperty.call(patch, key))) {
    const plannerUpdatedAt = new Date().toISOString();
    await db().execute({
      sql: `UPDATE planner_preferences SET monthly_amount = ?, plan_month = ?,
        initialized = 1, updated_at = ? WHERE id = 1`,
      args: [
        next.monthly_amount,
        next.plan_month,
        plannerUpdatedAt
      ]
    });
    Object.assign(next, { planner_initialized: true, planner_updated_at: plannerUpdatedAt });
  }
  return next;
}

export async function replaceFunds(funds) {
  await ensureSchema();
  const now = new Date().toISOString();
  const statements = [{ sql: "DELETE FROM funds" }];
  funds.forEach((fund, position) => statements.push({
    sql: `INSERT INTO funds (name, position, monthly_pct, crash_pct, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    args: [fund.name, position, fund.monthly_pct, fund.crash_pct, fund.note, now]
  }));
  await db().batch(statements, "write");

  await db().execute({
    sql: "UPDATE planner_preferences SET initialized = 1, updated_at = ? WHERE id = 1",
    args: [now]
  });
  return getSettings();
}

export async function setTrancheDeployment(cycleId, thresholdPct, deployed) {
  await ensureSchema();
  if (deployed) {
    await db().execute({
      sql: `INSERT INTO tranche_deployments (cycle_id, threshold_pct, deployed, deployed_at)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(cycle_id, threshold_pct) DO UPDATE SET deployed = 1, deployed_at = excluded.deployed_at`,
      args: [cycleId, thresholdPct, new Date().toISOString()]
    });
  } else {
    await db().execute({
      sql: "DELETE FROM tranche_deployments WHERE cycle_id = ? AND threshold_pct = ?",
      args: [cycleId, thresholdPct]
    });
  }
  return getSettings();
}

export async function fetchMarketData() {
  const url = (process.env.MARKET_DATA_URL || "").trim();
  if (!url) throw new Error("MARKET_DATA_URL is not configured.");
  const headers = {};
  if (process.env.MARKET_DATA_API_KEY) {
    headers.Authorization = `Bearer ${process.env.MARKET_DATA_API_KEY}`;
  }
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Market data provider returned HTTP ${response.status}.`);
  const payload = await response.json();
  const readField = path => path.split(".").reduce((value, key) => value?.[key], payload);
  const currentValue = Number(readField(process.env.MARKET_DATA_VALUE_FIELD || "value"));
  if (!Number.isFinite(currentValue) || currentValue <= 0) {
    throw new Error("Market data response did not contain a positive numeric index value at MARKET_DATA_VALUE_FIELD.");
  }
  const highValues = readField(process.env.MARKET_DATA_ALL_TIME_HIGH_FIELD || "");
  const historicalHighs = Array.isArray(highValues) ? highValues.map(Number).filter(value => Number.isFinite(value) && value > 0) : [];
  if (!historicalHighs.length) {
    throw new Error("Market data response did not contain historical high values at MARKET_DATA_ALL_TIME_HIGH_FIELD.");
  }
  return {
    currentValue,
    allTimeHigh: historicalHighs.reduce((high, value) => Math.max(high, value), currentValue)
  };
}

export async function fetchMarketValue() {
  return (await fetchMarketData()).currentValue;
}

export function marketDataLabel() {
  return process.env.MARKET_DATA_LABEL || "NIFTY 500 TRI";
}

export async function sendWhatsApp(bodyText) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const to = process.env.WHATSAPP_TO;
  const template = process.env.WHATSAPP_TEMPLATE_NAME || "crash_deployment_alert";
  const language = process.env.WHATSAPP_LANGUAGE || "en";
  if (!token || !phoneId || !to) {
    return { status: "not_configured", messageId: null, error: "WhatsApp credentials are incomplete." };
  }
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: template,
        language: { code: language },
        components: [{
          type: "body",
          parameters: [{ type: "text", text: bodyText.slice(0, 1024) }]
        }]
      }
    }),
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) {
    return { status: "sent", messageId: data.messages?.[0]?.id || null, error: null };
  }
  return {
    status: "failed",
    messageId: null,
    error: JSON.stringify(data).slice(0, 1000) || `WhatsApp HTTP ${response.status}`
  };
}

export function buildAlertText(settings, threshold, drawdown, amount) {
  const lines = [
    `${marketDataLabel()} crash alert: ${threshold}% threshold reached.`,
    `Cycle: ${settings.cycle_label}`,
    `Reference peak: ${settings.reference_peak.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
    `Current ${marketDataLabel()}: ${settings.current_value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
    `Drawdown: ${drawdown.toFixed(2)}%`,
    `Tranche: ${threshold}% trigger = INR ${Math.round(amount).toLocaleString("en-IN")}`,
    "Suggested fund split:"
  ];
  for (const item of settings.crash_allocations) {
    const pct = Number(item.pct) || 0;
    if (pct > 0) {
      lines.push(`${item.name}: ${pct}% = INR ${Math.round(amount * pct / 100).toLocaleString("en-IN")}`);
    }
  }
  lines.push("Review and invest manually. No order has been placed.");
  return lines.join("\n");
}

export async function runMarketCheck() {
  await ensureSchema();
  let settings = await getSettings();
  const crashAllocationTotal = settings.crash_allocations.reduce((sum, fund) => sum + fund.pct, 0);
  if (Math.abs(crashAllocationTotal - 100) >= 0.01) {
    throw new Error("Crash fund allocations must total 100% before automatic alerts can run.");
  }
  const marketData = await fetchMarketData();
  const basisChanged = settings.reference_basis !== marketDataLabel();
  const peakChanged = Math.abs(marketData.allTimeHigh - settings.reference_peak) > 0.01;
  const referenceCrossed = !basisChanged &&
    settings.reference_peak > 0 &&
    marketData.currentValue > settings.reference_peak;
  settings = await updateSettings({
    current_value: marketData.currentValue,
    reference_peak: marketData.allTimeHigh,
    reference_basis: marketDataLabel(),
    cycle_id: basisChanged || peakChanged ? settings.cycle_id + 1 : settings.cycle_id,
    last_check_at: new Date().toISOString(),
    last_check_status: referenceCrossed
      ? "Reference peak crossed"
      : basisChanged ? "Market data basis synchronized"
        : peakChanged ? "Online all-time high updated" : "Market data fetched successfully"
  });
  const drawdown = (marketData.currentValue / settings.reference_peak - 1) * 100;
  const c = db();
  const detected = [];

  for (const item of THRESHOLDS) {
    if (drawdown > item.threshold) continue;
    const amount = settings.reserve_amount * item.tranchePct / 100;
    const message = buildAlertText(settings, item.threshold, drawdown, amount);

    // Insert the trigger before sending. UNIQUE(cycle_id, threshold_pct) makes
    // concurrent/repeated cron invocations idempotent.
    const insert = await c.execute({
      sql: `INSERT INTO trigger_history
        (cycle_id, cycle_label, reference_basis, threshold_pct, tranche_pct, reference_peak,
         current_value, drawdown_pct, tranche_amount, detected_at, whatsapp_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        ON CONFLICT(cycle_id, threshold_pct) DO NOTHING`,
      args: [
        settings.cycle_id, settings.cycle_label, settings.reference_basis,
        item.threshold, item.tranchePct,
        settings.reference_peak, marketData.currentValue, drawdown, amount, new Date().toISOString()
      ]
    });

    if (Number(insert.rowsAffected) === 0) continue;

    let result;
    try {
      result = await sendWhatsApp(message);
    } catch (error) {
      result = { status: "failed", messageId: null, error: String(error.message || error).slice(0, 1000) };
    }
    await c.execute({
      sql: `UPDATE trigger_history
        SET whatsapp_status = ?, whatsapp_message_id = ?, whatsapp_error = ?
        WHERE cycle_id = ? AND threshold_pct = ?`,
      args: [result.status, result.messageId, result.error, settings.cycle_id, item.threshold]
    });
    detected.push({ threshold: item.threshold, amount, whatsapp_status: result.status });
  }

  return {
    ok: true,
    current_value: marketData.currentValue,
    reference_peak: settings.reference_peak,
    drawdown_pct: Number(drawdown.toFixed(4)),
    new_triggers: detected
  };
}

export function assertMethod(req, method) {
  if (req.method !== method) {
    throw Object.assign(new Error(`Method ${req.method} not allowed.`), { statusCode: 405 });
  }
}
