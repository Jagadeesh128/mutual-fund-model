# Crash Deployment Alert System — Local First

This version runs entirely on your computer. It does not require Vercel CLI.

## Requirements
- Node.js 20+
- npm

## Run locally
```bash
npm install
cp .env.local.example .env.local
npm run dev
```
Open http://localhost:3000 and test the database at http://localhost:3000/api/health.

The local database is `data/local.db`, created automatically. It persists across server restarts. A new database starts without fund names or allocation percentages; enter those in Admin. Admin fields are locked by default; unlock them to edit and explicitly save changes. Fund names, monthly and crash allocations, notes, plan month, investment amount, reserve, index values, and cycle settings are loaded from and saved to the database when connected. Monthly investment and crash reserve amounts are limited to ₹100 crore. Crash tranche deployment confirmations are saved per cycle and reset logically when a new cycle starts. Amounts display in full with a compact equivalent (for example, ₹10,000 (10K)). The browser keeps a local fallback copy; API URL and dashboard access key remain browser-local. Do not delete this file if you want to keep settings and trigger history. `data/` and `.env.local` are git-ignored.

## Local scheduled checks
Set `ENABLE_SCHEDULER=true` in `.env.local` when a verified index data endpoint and WhatsApp Cloud API credentials are configured. `LOCAL_CHECK_CRON=*/30 * * * *` runs every 30 minutes while your computer and Node process are running. If your computer sleeps or is off, checks pause.

## Integrations
Set `MARKET_DATA_URL`, `MARKET_DATA_VALUE_FIELD`, `MARKET_DATA_ALL_TIME_HIGH_FIELD`, `MARKET_DATA_LABEL`, optional `MARKET_DATA_API_KEY`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TO`, `WHATSAPP_TEMPLATE_NAME`, and `WHATSAPP_LANGUAGE` in `.env.local`. Do not put secrets in the HTML or commit `.env.local`. The high field must be an array of historical highs from the same index series as the current value. Yahoo Finance's `^CRSLDX` is the NIFTY 500 price index, not TRI, and its quote may be delayed; the available Yahoo history starts in 2005, and its chart endpoint is unofficial and subject to availability/rate limits. The dashboard computes the online all-time high from the provider's available historical highs and uses it as the saved reference peak for drawdown and scheduled alerts. Market refreshes update that value and begin a new alert cycle when the peak changes. The Crash tab refreshes on load, when opened, and every five minutes; manual refresh stores the current value without sending WhatsApp alerts. While the dashboard is open, it shows a browser popup when the current price exceeds the previous reference peak; a new all-time high then becomes the next reference peak. Automatic WhatsApp threshold alerts remain controlled separately by the scheduler.

## Later: deploy to Vercel + Turso
Push the project to a private GitHub repo, import it into Vercel, connect Turso, and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to the cloud credentials. Also configure the dashboard key, cron secret, market data and WhatsApp variables. Use a `libsql://...` Turso URL in production; do not use the local `file:` URL on Vercel.

Vercel's `vercel.json` starter schedule is daily. For 30-minute production monitoring, choose a scheduling service/plan that supports that frequency or use an external scheduler.

## Tables and duplicate prevention
`app_settings` stores alert-service settings. `funds` stores one row per fund, including its monthly and crash percentages and research note. `planner_preferences` stores the monthly amount and plan month. `trigger_history` stores unique threshold alerts. A database uniqueness constraint on `(cycle_id, threshold_pct)` prevents repeat trigger inserts in the same cycle.
