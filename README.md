# DSA Sprint

DSA Sprint is a personal Data Structures and Algorithms learning tracker that helps users follow a structured problem-solving roadmap, track their progress, and synchronize their learning data securely with their own Google Drive account.

Each user authorizes their own Google account. Progress is stored in that user's private Google Drive `appDataFolder`. There is no shared database or DSA Sprint backend.

## Features

- Local-first progress saving — changes persist immediately on the device.
- Google Drive backup via each user's private `appDataFolder` (hidden from normal Drive view).
- Access token persisted in `localStorage` — stays connected across reloads; reconnect only after expiry or manual disconnect.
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

### 2. Configure Google OAuth client ID

Copy `.env.example` to `.env` and set your Google OAuth Web client ID:

```bash
VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com
```

Client IDs are public. Never add a client secret to frontend files.

### 3. Run development server

```bash
npm run dev
```

### 4. Build for production

```bash
npm run build
```

Output goes to `dist/`. Preview it locally with:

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
6. Add your deployed HTTPS origin under **Authorized JavaScript origins** (GitHub Pages project sites: `https://USERNAME.github.io`).
7. Set the OAuth Web client ID in `.env` as `VITE_GOOGLE_CLIENT_ID`.
8. For External / Testing audience, add test Google accounts. Before public distribution, follow any Google verification requirements shown for your consent screen.

## Publish (GitHub Pages)

1. Upload the source files (not `node_modules/`, `dist/`, or `.env`) to the root of a GitHub repository.
2. Enable GitHub Pages from the `main` branch, root folder.
3. Open the HTTPS URL in Chrome on Android and choose **Install app** / **Add to Home screen**.

## Sync behavior

- Local-first: progress saves immediately on the device.
- On first visit, the app merges all device snapshots once. Later local changes sync after a short debounce. While connected, the app checks Drive every minute using file versions and downloads snapshots only when Drive changed; unchanged checks do not write anything.
- Each browser/device writes its own snapshot file in the hidden app-data folder. Sync reads all device snapshots and merges per problem using timestamps, avoiding one device overwriting another device's backup.
- Daily study time, challenge start date and deadline are saved locally and included in Drive settings sync. The roadmap schedules the 150 problems by topic against those dates, then reserves the final week for revision and the deadline day for a timed assessment.
- Access tokens are stored in `localStorage` and restored on load. Reconnect only after token expiry or manual disconnect.
- Cloud backup is in the hidden app-specific `appDataFolder`, not visible in the normal Drive file list. Users can remove the app's stored data from Google Drive app management.
- If offline, local progress remains saved and can sync later.
- The app has no central admin access to users' progress.

## Icons

The app uses a single `icons/icon.png` as the favicon, apple-touch icon, and PWA icon, referenced from `manifest.webmanifest` with purpose `any maskable`.

References:

- App data folder: https://developers.google.com/workspace/drive/api/guides/appdata
- OAuth scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive JS quickstart: https://developers.google.com/workspace/drive/api/quickstart/js
