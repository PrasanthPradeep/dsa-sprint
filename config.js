// Google OAuth 2.0 Web client ID is provided via .env (GOOGLE_CLIENT_ID).
// Client IDs are public; never add a client secret to frontend files.
window.DSA_SPRINT_CONFIG = {
  googleClientId: (typeof process !== 'undefined' && process.env && process.env.GOOGLE_CLIENT_ID) || "YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com"
};
