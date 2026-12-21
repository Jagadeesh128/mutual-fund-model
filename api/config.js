import { getSettings, updateSettings, json, readJson, requireApiKey } from "./_lib.js";

const MAX_AMOUNT = 1_000_000_000;

export default async function handler(req, res) {
  try {
    if (req.method !== "PUT") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const body = await readJson(req);
    const currentSettings = await getSettings();
    const patch = {};

    if (Object.prototype.hasOwnProperty.call(body, "reserve_amount")) {
      const reserve = Number(body.reserve_amount);
      if (!Number.isFinite(reserve) || reserve < 0 || reserve > MAX_AMOUNT) {
        return json(res, 400, { error: "Reserve must be between zero and ₹100 crore." });
      }
      patch.reserve_amount = reserve;
    }

    if (Object.prototype.hasOwnProperty.call(body, "current_value")) {
      const current = Number(body.current_value);
      if (!Number.isFinite(current) || current < 0) {
        return json(res, 400, { error: "Current TRI must be zero or greater." });
      }
      patch.current_value = current;
    }

    if (Object.prototype.hasOwnProperty.call(body, "cycle_label")) {
      if (typeof body.cycle_label !== "string" || body.cycle_label.trim().length > 120) {
        return json(res, 400, { error: "Cycle label must be 120 characters or fewer." });
      }
      patch.cycle_label = body.cycle_label.trim() || currentSettings.cycle_label;
    }

    if (Object.prototype.hasOwnProperty.call(body, "monthly_amount")) {
      const amount = Number(body.monthly_amount);
      if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
        return json(res, 400, { error: "Monthly amount must be between zero and ₹100 crore." });
      }
      patch.monthly_amount = amount;
    }

    if (Object.prototype.hasOwnProperty.call(body, "plan_month")) {
      if (typeof body.plan_month !== "string" ||
        (body.plan_month !== "" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(body.plan_month))) {
        return json(res, 400, { error: "Plan month must be blank or use YYYY-MM format." });
      }
      patch.plan_month = body.plan_month;
    }

    if (!Object.keys(patch).length) {
      return json(res, 400, { error: "No supported settings were provided." });
    }

    const updated = await updateSettings(patch);
    return json(res, 200, {
      ok: true,
      message: "Settings saved to the database.",
      planner_initialized: updated.planner_initialized,
      reference_peak: updated.reference_peak,
      reference_basis: updated.reference_basis,
      cycle_id: updated.cycle_id
    });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
