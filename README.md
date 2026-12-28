# DSA Sprint PWA — user-owned Google Drive sync

Each user authorizes their own Google account. Progress is stored in that user's private Google Drive `appDataFolder`. There is no shared database or DSA Sprint backend.

## Google Cloud setup
1. Create a project at https://console.cloud.google.com/
2. Enable **Google Drive API**.
3. Configure Google Auth Platform consent screen / branding and audience.
4. Add OAuth scope: `https://www.googleapis.com/auth/drive.appdata`.
5. Create Credentials → OAuth client ID → **Web application**.
6. Add your deployed HTTPS site origin under **Authorized JavaScript origins** (for GitHub Pages project sites, origin is `https://USERNAME.github.io`).
7. Put the OAuth Web client ID in `config.js`, replacing the placeholder. Client IDs are public; never add a client secret to frontend files.
8. For External / Testing audience, add test Google accounts. Before public distribution, follow any Google verification requirements shown for your consent screen.

References:
- App data folder: https://developers.google.com/workspace/drive/api/guides/appdata
- OAuth scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive JS quickstart: https://developers.google.com/workspace/drive/api/quickstart/js

## Publish
Upload every file in this folder to the root of a GitHub repository. Enable GitHub Pages from `main` / root. Open the HTTPS URL in Chrome on Android and choose Install app / Add to Home screen.

## Sync behavior
- Local-first: progress saves immediately on the device.
- Changes sync after a short debounce, on reconnect, and when the app returns to focus.
- Each browser/device writes its own snapshot file in the hidden app-data folder. Sync reads all device snapshots and merges per problem using timestamps, avoiding one device overwriting another device's backup.
- Access tokens stay in memory only. Reconnect may be required after reloading the PWA or token expiry.
- Cloud backup is in the hidden app-specific `appDataFolder`, not visible in the normal Drive file list. Users can remove the app's stored data from Google Drive app management.
- If offline, local progress remains saved and can sync later.
- The app has no central admin access to users' progress.
