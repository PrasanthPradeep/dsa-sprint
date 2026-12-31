import { randomBytes } from "node:crypto";
import { makeAuthorizationUrl, setStateCookie } from "../../lib/google-auth.js";

export default function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const state = randomBytes(32).toString("base64url");
    setStateCookie(res, state);
    return res.redirect(302, makeAuthorizationUrl(state).toString());
  } catch (error) {
    return res.status(500).send(error.message);
  }
}
