import {
  appOrigin, clearStateCookie, exchangeCode, redirectUri, setSessionCookie,
  stateCookie, stateMatches
} from "../../lib/google-auth.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  clearStateCookie(res);
  if (req.query.error) return res.redirect(302, `${appOrigin()}/?google=error`);
  if (!req.query.code || !stateMatches(stateCookie(req), req.query.state)) return res.status(400).send("Google authorization state did not match. Please reconnect from the app.");
  try {
    const tokens = await exchangeCode(req.query.code);
    if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Disconnect DSA Sprint from your Google Account permissions, then connect again.");
    setSessionCookie(res, tokens.refresh_token);
    return res.redirect(302, `${appOrigin()}/?google=connected`);
  } catch (error) {
    return res.status(400).send(`Google Drive connection failed: ${error.message}`);
  }
}
