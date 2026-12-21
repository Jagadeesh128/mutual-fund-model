import { ensureSchema, json } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });
  try {
    await ensureSchema();
    return json(res, 200, { ok: true, database: "connected", time: new Date().toISOString() });
  } catch (error) {
    return json(res, 503, { ok: false, error: error.message });
  }
}
