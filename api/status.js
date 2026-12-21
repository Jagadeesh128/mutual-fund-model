import { getSettings, json, marketDataLabel, requireApiKey } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const s = await getSettings();
    return json(res, 200, {
      reserve_amount: s.reserve_amount,
      peak: s.reference_peak,
      current_value: s.current_value,
      market_data_label: marketDataLabel(),
      reference_basis: s.reference_basis,
      cycle_label: s.cycle_label,
      cycle_id: s.cycle_id,
      deployed_tranches: s.deployed_tranches,
      funds: s.funds,
      fund_names: s.fund_names,
      monthly_allocations: s.monthly_allocations,
      crash_allocations: s.planner_crash_allocations,
      monthly_amount: s.monthly_amount,
      plan_month: s.plan_month,
      planner_initialized: s.planner_initialized,
      market_data_configured: Boolean(process.env.MARKET_DATA_URL),
      whatsapp_configured: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TO),
      poll_minutes: null,
      last_check_at: s.last_check_at,
      last_check_status: s.last_check_status
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
