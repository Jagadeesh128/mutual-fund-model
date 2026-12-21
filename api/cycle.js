import { fetchMarketData, getSettings, marketDataLabel, updateSettings, json, readJson, requireApiKey } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const body = await readJson(req);
    const old = await getSettings();
    if (old.reference_basis !== marketDataLabel()) {
      return json(res, 409, { error: `Refresh market data to synchronize the reference peak for ${marketDataLabel()} before starting a new cycle.` });
    }
    const marketData = await fetchMarketData();
    const updated = await updateSettings({
      current_value: marketData.currentValue,
      cycle_label: String(body.cycle_label || "New cycle").trim(),
      cycle_id: old.cycle_id + 1,
      last_check_status: "New deployment cycle started"
    });
    return json(res, 200, {
      ok: true,
      reference_peak: updated.reference_peak,
      current_value: updated.current_value,
      reference_basis: updated.reference_basis,
      cycle_id: updated.cycle_id
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
