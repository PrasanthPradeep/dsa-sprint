import { assertSameOrigin, clearSessionCookie, revokeToken, session } from "../../lib/google-auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    assertSameOrigin(req);
    const saved = session(req);
    clearSessionCookie(res);
    if (saved) await revokeToken(saved.refreshToken);
    return res.status(200).json({ connected: false });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
