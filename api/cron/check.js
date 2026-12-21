import { json, runMarketCheck } from "../_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed." });
  }
  const secret = process.env.CRON_SECRET || "";
  const auth = req.headers.authorization || "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return json(res, 401, { error: "Unauthorized scheduled invocation." });
  }
  try {
    const result = await runMarketCheck();
    return json(res, 200, result);
  } catch (error) {
    console.error("Scheduled market check failed:", error);
    return json(res, 500, { error: error.message });
  }
}
