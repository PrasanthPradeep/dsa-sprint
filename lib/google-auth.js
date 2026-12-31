import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

const SESSION_COOKIE = "dsa_google_session";
const STATE_COOKIE = "dsa_google_oauth_state";
const SCOPE = "https://www.googleapis.com/auth/drive.appdata";

export function appOrigin() {
  const value = process.env.APP_ORIGIN;
  if (!value) throw new Error("APP_ORIGIN is not configured.");
  return new URL(value).origin;
}

export function clientId() {
  const value = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
  if (!value) throw new Error("GOOGLE_CLIENT_ID is not configured.");
  return value;
}

function clientSecret() {
  const value = process.env.GOOGLE_CLIENT_SECRET;
  if (!value) throw new Error("GOOGLE_CLIENT_SECRET is not configured.");
  return value;
}

function encryptionKey() {
  const value = process.env.GOOGLE_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("GOOGLE_SESSION_SECRET must be at least 32 characters.");
  return createHash("sha256").update(value).digest();
}

export function redirectUri() {
  return `${appOrigin()}/api/google/callback`;
}

export function cookieValue(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function appendCookie(res, value) {
  const current = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", current ? [...(Array.isArray(current) ? current : [current]), value] : value);
}

export function setStateCookie(res, value) {
  appendCookie(res, cookie(STATE_COOKIE, value, 600));
}

export function clearStateCookie(res) {
  appendCookie(res, cookie(STATE_COOKIE, "", 0));
}

export function stateCookie(req) {
  return cookieValue(req, STATE_COOKIE);
}

export function stateMatches(expected, actual) {
  if (!expected || !actual) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function makeAuthorizationUrl(state) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state
  }).toString();
  return url;
}

export async function exchangeCode(code) {
  return tokenRequest({
    code,
    client_id: clientId(),
    client_secret: clientSecret(),
    redirect_uri: redirectUri(),
    grant_type: "authorization_code"
  });
}

export async function refreshAccessToken(refreshToken) {
  return tokenRequest({
    client_id: clientId(),
    client_secret: clientSecret(),
    refresh_token: refreshToken,
    grant_type: "refresh_token"
  });
}

export async function revokeToken(token) {
  if (!token) return;
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token })
  });
}

async function tokenRequest(parameters) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(parameters)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${result.error || "Google token request failed"}: ${result.error_description || ""}`.trim());
  return result;
}

export function setSessionCookie(res, refreshToken) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({ refreshToken }), "utf8"), cipher.final()]);
  const packed = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
  appendCookie(res, cookie(SESSION_COOKIE, packed, 60 * 60 * 24 * 180));
}

export function clearSessionCookie(res) {
  appendCookie(res, cookie(SESSION_COOKIE, "", 0));
}

export function session(req) {
  const packed = cookieValue(req, SESSION_COOKIE);
  if (!packed) return null;
  try {
    const data = Buffer.from(packed, "base64url");
    if (data.length < 29) return null;
    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const ciphertext = data.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    const value = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
    return value.refreshToken ? value : null;
  } catch {
    return null;
  }
}

export function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (origin && origin !== appOrigin()) throw new Error("Request origin did not match the app.");
}

export { SESSION_COOKIE, STATE_COOKIE };
