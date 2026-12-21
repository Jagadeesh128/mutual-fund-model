import { db, ensureSchema, json, requireApiKey } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    await ensureSchema();
    const result = await db().execute("SELECT * FROM trigger_history ORDER BY id DESC LIMIT 250");
    return json(res, 200, result.rows.map(row => ({
      ...row,
      id: Number(row.id),
      cycle_id: Number(row.cycle_id),
      threshold_pct: Number(row.threshold_pct),
      tranche_pct: Number(row.tranche_pct),
      reference_peak: Number(row.reference_peak),
      current_value: Number(row.current_value),
      drawdown_pct: Number(row.drawdown_pct),
      tranche_amount: Number(row.tranche_amount)
    })));
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
