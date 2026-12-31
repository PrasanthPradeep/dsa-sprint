import { assertSameOrigin, clearSessionCookie, refreshAccessToken, session } from "../../lib/google-auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    assertSameOrigin(req);
    const saved = session(req);
    if (!saved) return res.status(401).json({ connected: false });
    const tokens = await refreshAccessToken(saved.refreshToken);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ access_token: tokens.access_token, expires_in: tokens.expires_in || 3600 });
  } catch (error) {
    const status = /invalid_grant|invalid refresh token/i.test(error.message) ? 401 : 500;
    if (status === 401) clearSessionCookie(res);
    return res.status(status).json({ error: error.message, connected: status !== 401 });
  }
}
