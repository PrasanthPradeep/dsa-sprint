// Google OAuth 2.0 Web client ID is provided via .env (VITE_GOOGLE_CLIENT_ID).
// Client IDs are public; never add a client secret to frontend files.
const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
window.DSA_SPRINT_CONFIG = {
  googleClientId: env.VITE_GOOGLE_CLIENT_ID || "YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com"
};
