import { fetchMarketData, getSettings, json, marketDataLabel, requireApiKey, updateSettings } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const marketData = await fetchMarketData();
    const currentSettings = await getSettings();
    const basis = marketDataLabel();
    const basisChanged = currentSettings.reference_basis !== basis;
    const peakChanged = Math.abs(marketData.allTimeHigh - currentSettings.reference_peak) > 0.01;
    const referenceCrossed = !basisChanged && (
      currentSettings.last_check_status === "Reference peak crossed" ||
      (currentSettings.reference_peak > 0 && marketData.currentValue > currentSettings.reference_peak)
    );
    const updatedAt = new Date().toISOString();
    const updated = await updateSettings({
      current_value: marketData.currentValue,
      reference_peak: marketData.allTimeHigh,
      reference_basis: basis,
      cycle_id: basisChanged || peakChanged ? currentSettings.cycle_id + 1 : currentSettings.cycle_id,
      last_check_at: updatedAt,
      last_check_status: basisChanged
        ? "Market data basis synchronized"
        : peakChanged ? "Online all-time high updated" : "Market value refreshed from dashboard"
    });
    return json(res, 200, {
      current_value: marketData.currentValue,
      reference_peak: updated.reference_peak,
      all_time_high: marketData.allTimeHigh,
      reference_basis: updated.reference_basis,
      cycle_id: updated.cycle_id,
      reference_crossed: referenceCrossed,
      new_all_time_high: peakChanged,
      new_cycle_started: basisChanged || peakChanged,
      updated_at: updatedAt,
      market_data_label: marketDataLabel(),
      message: `${marketDataLabel()} updated. No alerts were sent.`
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
