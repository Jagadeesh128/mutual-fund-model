import { json, requireApiKey, sendWhatsApp } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
    requireApiKey(req);
    const result = await sendWhatsApp("Test from your crash deployment alert system. WhatsApp delivery is connected.");
    if (result.status !== "sent") return json(res, 400, { error: result.error || "WhatsApp test failed." });
    return json(res, 200, { ok: true, message: "Test message accepted by WhatsApp API.", message_id: result.messageId });
  } catch (error) {
    return json(res, error.statusCode || 500, { error: error.message });
  }
}
