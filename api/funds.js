import { replaceFunds, json, readJson, requireApiKey } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "PUT") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const body = await readJson(req);
    if (!Array.isArray(body.funds) || body.funds.length > 500) {
      return json(res, 400, { error: "Funds must be a list with no more than 500 entries." });
    }

    const funds = [];
    const names = new Set();
    for (const fund of body.funds) {
      if (!fund || typeof fund.name !== "string" || !fund.name.trim() || fund.name.trim().length > 120) {
        return json(res, 400, { error: "Each fund needs a name of 1 to 120 characters." });
      }
      const name = fund.name.trim();
      const key = name.toLocaleLowerCase();
      if (names.has(key)) return json(res, 400, { error: "Fund names must be unique." });
      names.add(key);

      const monthly = Number(fund.monthly_pct);
      const crash = Number(fund.crash_pct);
      if (![monthly, crash].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
        return json(res, 400, { error: "Fund percentages must be between 0 and 100." });
      }
      if (typeof fund.note !== "string" || fund.note.length > 5000) {
        return json(res, 400, { error: "Each fund note must be 5000 characters or fewer." });
      }
      funds.push({ name, monthly_pct: monthly, crash_pct: crash, note: fund.note });
    }

    const updated = await replaceFunds(funds);
    const crashTotal = funds.reduce((sum, fund) => sum + fund.crash_pct, 0);
    return json(res, 200, {
      ok: true,
      message: "Fund settings saved to the database.",
      funds: updated.funds,
      alerts_allocations_updated: Math.abs(crashTotal - 100) < 0.01
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
