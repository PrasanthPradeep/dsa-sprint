# DSA Sprint PWA — user-owned Google Drive sync

Each user authorizes their own Google account. Progress is stored in that user's private Google Drive ppDataFolder. There is no shared database or DSA Sprint backend.

## Setup

1. Install dependencies:
   `
   npm install
   `

2. Copy .env.example to .env and set your Google OAuth client ID:
   `
   VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com
   `

3. Run dev server:
   `
   npm run dev
   `

4. Build for production:
   `
   npm run build
   `

## Google Cloud setup

1. Create a project at https://console.cloud.google.com/
2. Enable **Google Drive API**.
3. Configure Google Auth Platform consent screen / branding and audience.
4. Add OAuth scope: https://www.googleapis.com/auth/drive.appdata.
5. Create Credentials → OAuth client ID → **Web application**.
6. Add your deployed HTTPS site origin under **Authorized JavaScript origins** (for GitHub Pages project sites, origin is https://USERNAME.github.io).
7. Set the OAuth Web client ID in .env as VITE_GOOGLE_CLIENT_ID. Client IDs are public; never add a client secret to frontend files.
8. For External / Testing audience, add test Google accounts. Before public distribution, follow any Google verification requirements shown for your consent screen.

## Publish

Upload every file in this folder (except 
ode_modules/, dist/, .env) to the root of a GitHub repository. Enable GitHub Pages from main / root. Open the HTTPS URL in Chrome on Android and choose Install app / Add to Home screen.

## Sync behavior

- Local-first: progress saves immediately on the device.
- Changes sync after a short debounce, on reconnect, and when the app returns to focus.
- Each browser/device writes its own snapshot file in the hidden app-data folder. Sync reads all device snapshots and merges per problem using timestamps, avoiding one device overwriting another device's backup.
- Access tokens persist in localStorage so you stay signed in across reloads. Reconnect only after token expiry or manual disconnect.
- Cloud backup is in the hidden app-specific ppDataFolder, not visible in the normal Drive file list. Users can remove the app's stored data from Google Drive app management.
- If offline, local progress remains saved and can sync later.
- The app has no central admin access to users' progress.

## Scripts

| Script | Description |
|--------|-------------|
| 
pm run dev | Start Vite dev server |
| 
pm run build | Build production bundle to dist/ |
| 
pm run preview | Preview production build locally |

## Icons

The app uses a single icons/icon.png as the favicon, apple-touch icon, and PWA icon, referenced from manifest.webmanifest with purpose ny maskable.

References:
- App data folder: https://developers.google.com/workspace/drive/api/guides/appdata
- OAuth scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive JS quickstart: https://developers.google.com/workspace/drive/api/quickstart/js
