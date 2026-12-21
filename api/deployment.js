import { getSettings, json, readJson, requireApiKey, setTrancheDeployment, THRESHOLDS } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "PUT") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const body = await readJson(req);
    const threshold = Number(body.threshold_pct);
    if (!THRESHOLDS.some(item => item.threshold === threshold)) {
      return json(res, 400, { error: "Select a valid crash tranche threshold." });
    }
    if (!Number.isInteger(body.cycle_id) || body.cycle_id < 1 ||
      typeof body.deployed !== "boolean") {
      return json(res, 400, { error: "Cycle and deployment status are required." });
    }

    const current = await getSettings();
    if (current.cycle_id !== body.cycle_id) {
      return json(res, 409, { error: "The active cycle changed. Refresh the planner before updating deployment status." });
    }

    const updated = await setTrancheDeployment(body.cycle_id, threshold, body.deployed);
    return json(res, 200, {
      ok: true,
      cycle_id: updated.cycle_id,
      deployed_tranches: updated.deployed_tranches
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
