-- Turso/libSQL schema. The application runs these CREATE statements automatically.
CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  reserve_amount REAL NOT NULL DEFAULT 0,
  reference_peak REAL NOT NULL DEFAULT 0,
  current_value REAL NOT NULL DEFAULT 0,
  reference_basis TEXT NOT NULL DEFAULT 'NIFTY 500 TRI',
  cycle_label TEXT NOT NULL DEFAULT '',
  cycle_id INTEGER NOT NULL DEFAULT 1,
  -- Legacy compatibility field; fund splits are stored on individual funds rows.
  crash_allocations TEXT NOT NULL DEFAULT '[]',
  last_check_at TEXT,
  last_check_status TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trigger_history (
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
);

CREATE INDEX IF NOT EXISTS idx_trigger_history_detected
  ON trigger_history(detected_at DESC);

CREATE TABLE IF NOT EXISTS planner_preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  monthly_amount REAL NOT NULL DEFAULT 0,
  plan_month TEXT NOT NULL DEFAULT '',
  initialized INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- Fund names, allocation percentages, and research notes are stored per fund row.
CREATE TABLE IF NOT EXISTS funds (
  name TEXT PRIMARY KEY COLLATE NOCASE,
  position INTEGER NOT NULL,
  monthly_pct REAL NOT NULL DEFAULT 0 CHECK (monthly_pct >= 0 AND monthly_pct <= 100),
  crash_pct REAL NOT NULL DEFAULT 0 CHECK (crash_pct >= 0 AND crash_pct <= 100),
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- Manual deployment confirmations are isolated by cycle and threshold.
CREATE TABLE IF NOT EXISTS tranche_deployments (
  cycle_id INTEGER NOT NULL,
  threshold_pct INTEGER NOT NULL,
  deployed INTEGER NOT NULL DEFAULT 1 CHECK (deployed IN (0, 1)),
  deployed_at TEXT NOT NULL,
  PRIMARY KEY (cycle_id, threshold_pct)
);
