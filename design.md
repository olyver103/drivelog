[design.md](https://github.com/user-attachments/files/35644197/design.md)
# DriveLog – Technical Design

| | |
|---|---|
| **Version** | 1.0 (MVP) |
| **Status** | Draft for review |
| **Owner** | Oliver |
| **Date** | 2026-11-30 |
| **Related** | `spec.md` (requirements: FR-x, NFR-x) |

---

## 1. Overview

DriveLog is built as a **Progressive Web App (PWA)**. It is a website that the user adds to the iPhone Home Screen with Safari, after which it behaves like an app:
- full screen, with its own icon,
- works offline,
- keeps all data locally on the phone,
- can use the camera, photo library and GPS.

**Why a PWA and not a native iOS app** (decision T-1)

| Option | Cost | Mac needed | Verdict |
|---|---|---|---|
| Native Swift app, free Apple ID | €0 | Yes | Must be re-installed from a Mac every 7 days ❌ |
| Native Swift app, Apple Developer Program | $99/year | Yes | Breaks NFR-4 ❌ |
| React Native / Expo | €0 for development | No | Testing works through Expo Go, but a standalone install still needs a paid account ❌ |
| **PWA** | **€0** | **No** | Meets all requirements ✅ |

What we give up: background GPS, automatic trip detection, and real push notifications. None of these is in MVP scope (see spec §2.2 and §9).

## 2. Architecture

```
┌──────────────────────── iPhone (Safari / Home Screen app) ───────────────────────┐
│                                                                                   │
│   UI layer (views)          ── hash router ──   #/ , #/fuel/new , #/stats …       │
│        │                                                                          │
│   App logic (services)      fuel · trips · places · stats · backup · geo · photo  │
│        │                                                                          │
│   Data layer (db.js)        IndexedDB wrapper                                     │
│        │                                                                          │
│   IndexedDB  "drivelog"     car · fuelups · trips · places · photos · meta        │
│                                                                                   │
│   Service Worker            caches app files → offline (NFR-2)                    │
└───────────────────────────────────────────────────────────────────────────────────┘
          ▲  first load and updates only (static files, no user data)
          │
   GitHub Pages (free static hosting over HTTPS)
```

- **No backend.** The server only serves static files. User data never leaves the device (NFR-3).
- **HTTPS is required.** iOS allows GPS, camera and service workers only on HTTPS; GitHub Pages provides it for free.

## 3. Technology stack

| Area | Choice | Reason |
|---|---|---|
| Language | **Vanilla JavaScript (ES modules)**, HTML, CSS | No build step, nothing to install, easy to read and edit with Claude's help. |
| UI | Plain DOM rendering with small helper functions | The app has around 10 screens, so a framework isn't needed. |
| Routing | Hash router (`#/stats`) | Works on static hosting without server configuration. |
| Storage | **IndexedDB**, through the small `idb` library (~1 KB, vendored) | Stores structured data and photo Blobs; much larger limits than localStorage. |
| Charts | **Chart.js** (vendored file, not from a CDN) | Simple bar and line charts; works offline. |
| Offline | Service Worker + Web App Manifest | Home Screen install and offline use. |
| Hosting | **GitHub Pages** (free account) | Free HTTPS hosting; deploying = pushing files. |
| Testing | Manual test checklist (§12) + unit tests for calculations (plain JS test page) | Calculations are the riskiest logic. |

All third-party files are stored in the repo (`/vendor`) so the app has no runtime dependency on external servers.

## 4. Project structure

```
drivelog/
├── index.html              # app shell, <meta> tags for iOS, root <div id="app">
├── manifest.webmanifest    # name, icons, display: standalone, theme colors
├── sw.js                   # service worker: cache-first for app files
├── icons/                  # 180×180 apple-touch-icon, 192, 512
├── css/
│   └── app.css             # design tokens, light/dark via prefers-color-scheme
├── js/
│   ├── main.js             # bootstrap, router, first-launch check
│   ├── router.js
│   ├── i18n/sk.js          # all UI strings (NFR-9)
│   ├── db.js               # IndexedDB open, migrations, CRUD helpers
│   ├── services/
│   │   ├── car.js
│   │   ├── fuel.js         # fuel-up CRUD + price triad calculation (FR-4)
│   │   ├── trips.js        # live trip start/end, manual trips
│   │   ├── places.js       # place matching (FR-17)
│   │   ├── stats.js        # all statistics (pure functions)
│   │   ├── geo.js          # GPS with timeout (FR-11)
│   │   ├── photo.js        # capture + compression (NFR-10)
│   │   └── backup.js       # export/import of the backup file
│   ├── views/              # one file per screen
│   │   ├── setup.js  dashboard.js  fuelForm.js  fuelDetail.js
│   │   ├── tripStart.js  tripEnd.js  tripForm.js  tripDetail.js
│   │   ├── history.js  stats.js  places.js  settings.js
│   └── ui/                 # shared components: header, tab bar, list rows, dialogs, number input
├── vendor/
│   ├── idb.js
│   └── chart.umd.js
└── tests/
    └── calc.test.html      # unit tests for consumption, cost/km, place matching
```

## 5. Data model (IndexedDB)

Database name: `drivelog`, version `1`. All IDs are UUIDs (`crypto.randomUUID()`). All timestamps are ISO 8601 strings in local time with offset. Money and volumes are stored as **numbers** in base units (EUR, liters, km).

### 5.1 `car` (one record, key `"car"`)
```js
{
  id: "car",
  name: "Octavia",
  make: "Škoda", model: "Octavia III",       // optional
  plate: "BA123XY",                           // optional
  fuelType: "petrol" | "diesel",
  tankCapacityL: 50,                          // optional
  initialOdometerKm: 123450,
  createdAt, updatedAt
}
```

### 5.2 `fuelups` (key `id`, index `byDate` on `dateTime`, index `byOdometer`)
```js
{
  id, dateTime: "2026-11-30T17:42:00+01:00",
  odometerKm: 124010,
  liters: 42.31,
  pricePerLiter: 1.659,
  totalPrice: 70.19,
  fullTank: true,
  missedPrevious: false,                      // FR "nice to have", breaks a segment
  station: "Slovnaft Einsteinova",            // optional
  location: { lat, lon, accuracyM } | null,
  photoId: "uuid" | null,                     // → photos store
  note: "",
  createdAt, updatedAt
}
```

### 5.3 `trips` (key `id`, index `byStart` on `startTime`, index `status`)
```js
{
  id,
  status: "in_progress" | "done",
  startTime, endTime | null,
  startOdometerKm, endOdometerKm | null,
  distanceKm,                                 // derived, stored for fast stats
  startPoint: { lat, lon, accuracyM } | null,
  endPoint:   { lat, lon, accuracyM } | null,
  startPlaceId | null, endPlaceId | null,     // auto-matched
  startLabel: "", endLabel: "",               // free text, used when no place
  labelsManual: false,                        // true → don't re-label (FR-18)
  source: "live" | "manual",
  note: "",
  createdAt, updatedAt
}
```
At most one trip has `status = "in_progress"` (checked in `trips.start()`).

### 5.4 `places` (key `id`)
```js
{ id, name: "Práca", lat, lon, radiusM: 150, createdAt, updatedAt }
```

### 5.5 `photos` (key `id`)
```js
{ id, blob: Blob /* image/jpeg */, width, height, createdAt }
```
Photos are stored separately so that history lists never load image data.

### 5.6 `meta` (key-value)
`schemaVersion`, `lastBackupAt`, `settings: { gpsEnabled: true }`.

### 5.7 Migrations
`db.js` handles `onupgradeneeded` with a version switch, so future schema changes (e.g. multiple cars) only add steps without losing data.

## 6. Key logic

### 6.1 Price triad (FR-4)
The form tracks which two of {liters, pricePerLiter, totalPrice} were edited most recently and computes the third:
- `total = round2(liters × ppl)`
- `ppl = round3(total / liters)`
- `liters = round2(total / ppl)`

### 6.2 Consumption segments (spec §7.1)
`stats.buildSegments(fuelups)` is a pure function:
1. Sort fuel-ups by odometer.
2. Walk through them. A full-tank fuel-up closes the open segment (if any) and opens a new one.
3. The liters of every fuel-up after the opening full tank, up to and including the closing full tank, are added to the segment.
4. A fuel-up with `missedPrevious = true` discards the open segment.
5. Each segment = `{ fromOdo, toOdo, km, liters, cost, endDate, lPer100 }`.

Period averages use `Σliters / Σkm` over segments whose `endDate` is in the period.

### 6.3 Place matching (FR-17)
Haversine distance to every Place; pick the nearest with `distance ≤ radiusM + min(accuracyM, 100)`. Running this over 1500 trips × ~20 places is trivial, so no spatial index is needed.

### 6.4 GPS (FR-11, FR-12)
```js
getCurrentPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 })
```
Wrapped in a Promise that **always resolves**: to the position, or to `null` on error, timeout or disabled GPS. No `watchPosition`, no background use.

### 6.5 Photos (FR-7, NFR-10)
- Input: `<input type="file" accept="image/*">`. iOS then offers *Take Photo* or *Photo Library* itself.
- Compression: decode with `createImageBitmap`, scale the longest side down to **1280 px**, draw on a canvas, `toBlob("image/jpeg", 0.7)`; if the result is over 300 KB, retry at quality 0.55.
- Thumbnails are generated on the fly with `URL.createObjectURL`; object URLs are revoked when a view closes.

### 6.6 Statistics
All functions in `stats.js` are **pure**: `(data, period) → result`. They are computed on demand when the Statistics screen opens; with the target data volume (NFR-6) this takes well under 50 ms, so no caching is needed.

Top routes group trips by `(startPlaceId || startLabel) → (endPlaceId || endLabel)`; trips without labels are left out.

### 6.7 Backup and restore (FR-23, D-1)
- **Format:** one JSON file `drivelog-backup-YYYY-MM-DD.json`:
  ```js
  { app: "DriveLog", schemaVersion: 1, exportedAt, car, fuelups[], trips[], places[], meta,
    photos: [{ id, mime, dataBase64, width, height }] }
  ```
- **Export:** build the file → `navigator.share({ files: [file] })` opens the iOS share sheet (save to Files or iCloud Drive). Fallback: a download link.
- **Import:** a file picker → validate `app` and `schemaVersion` → confirmation dialog → clear all stores → write everything in **one transaction**, so a failed import leaves the old data intact.
- The dashboard shows a gentle hint if the last backup is older than 30 days.

### 6.8 Storage durability
- On first launch call `navigator.storage.persist()` to ask the browser not to evict data.
- Apps installed to the Home Screen have their own storage, separate from Safari tabs. Using the app inside a normal Safari tab shows a hint to "Add to Home Screen".

## 7. Screens and navigation

**Bottom tab bar** (always visible): **Prehľad** (Dashboard) · **História** (History) · **Štatistiky** (Statistics) · **Nastavenia** (Settings)

| Route | Screen | Main elements |
|---|---|---|
| `#/setup` | First-launch setup | Car form → *Continue* |
| `#/` | Dashboard | Car + odometer card · big **Start trip / End trip** button · **+ Fuel-up** button · 4 KPI tiles · last 5 entries |
| `#/trip/start` | Start trip (sheet) | Start odometer (pre-filled) · detected place · *Start* |
| `#/trip/end` | End trip (sheet) | End odometer · calculated distance · detected place · *Save* |
| `#/trip/new`, `#/trip/:id/edit` | Trip form | All fields for manual entry |
| `#/trip/:id` | Trip detail | Distance, duration, start → end, small map links (opens Apple Maps), *Save as place* |
| `#/fuel/new`, `#/fuel/:id/edit` | Fuel-up form | Odometer · liters · €/l · total · full-tank toggle · station · photo · note |
| `#/fuel/:id` | Fuel-up detail | Values, consumption of the segment it closes, photo |
| `#/history` | History | Segmented filter, month groups, swipe or long-press to delete |
| `#/stats` | Statistics | Period selector · sections Car & fuel / Trips / Habits |
| `#/places` | Places | List, *Add current location*, edit name and radius |
| `#/settings` | Settings | Car, Places, GPS toggle, Backup, Restore, Delete all, About |

**UX rules**
- Numeric fields use `inputmode="decimal"` and accept both `,` and `.` as decimal separators.
- Primary action buttons sit at the bottom of the screen, above the tab bar (NFR-7).
- Forms open as full-height sheets with *Cancel* top left and *Save* top right, following iOS conventions.
- Toasts confirm saves; destructive actions use a confirmation dialog.
- Maps: no embedded map in MVP; coordinates open in Apple Maps through `https://maps.apple.com/?ll=lat,lon`.

## 8. Visual design

- **Style:** clean, iOS-like. System font (`-apple-system`), large titles, grouped list cards.
- **Colors** (CSS variables, light and dark variants):
  - accent `#0A84FF` (actions), fuel `#FF9F0A`, trips `#30D158`, warning `#FF453A`
  - backgrounds and text follow the iOS system grays
- **Safe areas:** `env(safe-area-inset-*)` padding for the notch and home indicator.
- **Icon:** simple car or fuel-drop glyph on the accent color, 180×180 for the Home Screen.
- **Charts:** consistent series colors (fuel = orange, km = green), no 3D, values shown on tap.

## 9. Offline and updates

- `sw.js` precaches all app files on install (a versioned cache name such as `drivelog-v1.0.0`).
- Strategy: **cache-first** for app files. The app makes no other network requests.
- **Update flow:** a new deploy changes the cache version → the new service worker installs in the background → the app shows a banner "New version available – Reload".

## 10. Security and privacy

- No data leaves the device. No analytics, no external fonts, no CDN requests at runtime.
- Location is read only on explicit user actions (Start trip, End trip, Fuel-up save, Add place).
- The backup file contains all data, including locations and photos, in plain JSON. The user is told to store it somewhere private.
- A Content-Security-Policy meta tag restricts scripts to the app's own origin.

## 11. Error handling

| Situation | Behaviour |
|---|---|
| GPS denied, timeout or unavailable | Save without coordinates; small note "Poloha nedostupná" (location unavailable); never block. |
| IndexedDB quota exceeded | Error dialog suggesting removing old receipt photos and backing up. |
| Odometer lower than previous | Inline warning; saving is allowed (FR-6). |
| Invalid backup file | "Súbor nie je platná záloha DriveLog" (not a valid DriveLog backup); existing data untouched. |
| App opened in a Safari tab, not installed | Banner with steps to "Add to Home Screen". |

## 12. Testing

- **Unit tests** (`tests/calc.test.html`, runs in the browser): price triad, consumption segments (full, partial, missed, single fuel-up), cost per km, period filters, place matching, backup round-trip.
- **Manual checklist on iPhone:** install to Home Screen · first-launch setup · fuel-up with photo from the camera and from the library · live trip with GPS on and with GPS denied · manual trip · statistics with no data, little data and lots of data · airplane-mode launch · backup to Files → delete all → restore · light and dark mode · update banner after a new deploy.
- **Test data generator** (developer-only setting): creates 12 months of realistic trips and fuel-ups to check statistics and performance (NFR-6).

## 13. Deployment

1. Create a free GitHub account and a public repository `drivelog`.
2. Upload the project files (through the GitHub web UI; no git knowledge is required).
3. Turn on **Settings → Pages → Deploy from branch `main` / root**.
4. Open `https://<username>.github.io/drivelog/` in **Safari on the iPhone** → Share → **Add to Home Screen**.
5. To deploy an update: upload the changed files and bump the cache version in `sw.js`.

> The repository is public, but it only contains the app's code. All user data stays on the phone.

## 14. Implementation plan

| Milestone | Content | Done when |
|---|---|---|
| **M1 – Skeleton** | Shell, router, tab bar, manifest, service worker, IndexedDB, setup screen | The app installs to the Home Screen and opens offline |
| **M2 – Fuel-ups** | Form, price triad, photo, history list, detail | US-2, US-3 pass |
| **M3 – Trips and Places** | Live start/end, GPS, manual trip, Places, matching | US-4, US-5 pass |
| **M4 – Dashboard and Statistics** | KPIs, segments, all statistics, charts | US-6 passes; unit tests green |
| **M5 – Backup and polish** | Backup/restore, error states, dark mode, test data generator | US-7, US-8 and the full checklist pass |

## 15. Decisions log

| ID | Decision | Alternatives considered |
|---|---|---|
| T-1 | PWA instead of a native app | Swift (needs a Mac and/or $99/year), Expo |
| T-2 | Vanilla JS, no build step | React/Vue (adds tooling, not needed at this size) |
| T-3 | IndexedDB for data and photos | localStorage (5 MB limit, no Blobs) |
| T-4 | GitHub Pages hosting | Netlify or Cloudflare Pages (also free, but another account) |
| T-5 | No embedded map; open Apple Maps | Leaflet + OSM tiles (needs network, tile usage policy) |
| T-6 | GPS only on user actions | Continuous tracking (not possible in the background on iOS web apps) |
| D-1 | Backup/restore included | (from spec) |
| D-2 | Slovak UI, strings in one file | (from spec) |
