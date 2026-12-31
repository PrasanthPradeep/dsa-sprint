# DSA Sprint

DSA Sprint is a personal Data Structures and Algorithms learning tracker that helps users follow a structured problem-solving roadmap, track their progress, and synchronize their learning data securely with their own Google Drive account.

Each user authorizes their own Google account. Progress is stored in that user's private Google Drive `appDataFolder`. A small Vercel serverless OAuth endpoint keeps the Google refresh token encrypted in a secure, HTTP-only cookie; it does not read or store progress data.

## Features

- Local-first progress saving — changes persist immediately on the device.
- Google Drive backup via each user's private `appDataFolder` (hidden from normal Drive view).
- Google access tokens are renewed by the Vercel OAuth endpoint, so the browser does not ask the user to reconnect each time an access token expires.
- Cross-device snapshot merge by timestamp — each device writes its own snapshot; newer edits win.
- One sync on startup, debounced sync after local changes, and lightweight remote checks while connected.
- Offline-first: local progress stays saved and can sync later.
- PWA installable via web manifest and service worker for offline caching.
- Single app icon (`icons/icon.png`) used for favicon, apple-touch icon, and PWA icons.

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Google OAuth on Vercel

Set these Vercel environment variables for Production (and Preview if needed):

```bash
VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com
GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_OAUTH_CLIENT_SECRET
GOOGLE_SESSION_SECRET=GENERATE_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS_LONG
APP_ORIGIN=https://YOUR_DSA_SUBDOMAIN
```

The client ID is public. Keep `GOOGLE_CLIENT_SECRET` and `GOOGLE_SESSION_SECRET` in Vercel only; never put either in frontend files or commit them. Keep the same `GOOGLE_SESSION_SECRET` across redeploys so the existing encrypted session remains readable.

### 3. Run development server

```bash
npm run dev
```

### 4. Build for production

```bash
npm run build
```

Output goes to `dist/`. Preview the static frontend locally with:

```bash
npm run preview
```

## Scripts

| Script            | Description                          |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Start Vite dev server                |
| `npm run build`   | Build production bundle to `dist/`   |
| `npm run preview` | Preview the production build locally |

## Google Cloud setup

1. Create a project at https://console.cloud.google.com/
2. Enable **Google Drive API**.
3. Configure the OAuth consent screen (branding and audience).
4. Add OAuth scope: `https://www.googleapis.com/auth/drive.appdata`.
5. Create Credentials → OAuth client ID → **Web application**.
6. Add your deployed HTTPS origin under **Authorized JavaScript origins**.
7. Add `https://YOUR_DSA_SUBDOMAIN/api/google/callback` under **Authorized redirect URIs**.
8. Set the Vercel environment variables above and redeploy.
9. For External / Testing audience, add test Google accounts. Google refresh tokens for External apps in Testing expire after 7 days, so move the consent screen to Production for persistent connection (and complete any verification Google requires for the requested Drive scope).

Local frontend preview does not include Vercel API routes, so Google Drive connect and token renewal work on the deployed Vercel app.

## Publish (Vercel with Cloudflare DNS)

1. Import the repository into Vercel and deploy the Vite project with the `api/` functions included.
2. Add the environment variables from the Google OAuth section and redeploy.
3. Point the DSA subdomain in Cloudflare to the Vercel project using the DNS records Vercel provides.
4. Add that subdomain to the Vercel project and set `APP_ORIGIN` to its HTTPS origin.
5. Open the HTTPS URL in Chrome on Android and choose **Install app** / **Add to Home screen**.

## Sync behavior

- Local-first: progress saves immediately on the device.
- On first visit, the app merges all device snapshots once. Later local changes sync after a short debounce. While connected, the app checks Drive every minute using file versions and downloads snapshots only when Drive changed; unchanged checks do not write anything.
- Each browser/device writes its own snapshot file in the hidden app-data folder. Sync reads all device snapshots and merges per problem using timestamps, avoiding one device overwriting another device's backup.
- Daily study time, challenge start date and deadline are saved locally and included in Drive settings sync. The roadmap schedules the 150 problems by topic against those dates, then reserves the final week for revision and the deadline day for a timed assessment.
- Google refresh tokens are encrypted with `GOOGLE_SESSION_SECRET` and stored in an HTTP-only, secure, same-site cookie. Vercel exchanges them for short-lived access tokens when needed. The frontend stores only short-lived access tokens and their expiry in `localStorage`.
- `GOOGLE_CLIENT_SECRET` is used only by the Vercel serverless OAuth routes. Google Drive requests still go directly from the browser to the user's `appDataFolder`; progress contents are not sent to the Vercel backend.
- Cloud backup is in the hidden app-specific `appDataFolder`, not visible in the normal Drive file list. Users can remove the app's stored data from Google Drive app management.
- If offline, local progress remains saved and can sync later.
- The app has no central admin access to users' progress.

## Icons

The app uses a single `icons/icon.png` as the favicon, apple-touch icon, and PWA icon, referenced from `manifest.webmanifest` with purpose `any maskable`.

References:

- App data folder: https://developers.google.com/workspace/drive/api/guides/appdata
- OAuth scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive JS quickstart: https://developers.google.com/workspace/drive/api/quickstart/js
