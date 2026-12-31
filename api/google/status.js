import { session } from "../../lib/google-auth.js";

export default function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ connected: !!session(req) });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
