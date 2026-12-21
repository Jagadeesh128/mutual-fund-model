import { json, requireApiKey, runMarketCheck } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const result = await runMarketCheck();
    return json(res, 200, result);
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
