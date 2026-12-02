[README.md](https://github.com/user-attachments/files/35765419/README.md)
# Author: Oliver Šefčík
# DriveLog 🚗⛽

**A personal trip and fuel log for one car, built as an iPhone web app.**

DriveLog tracks fuel-ups and trips and turns them into a clear overview of the car's real fuel consumption, running costs and driving habits. It runs on the iPhone like a normal app, works offline and keeps all data **only on the phone**. There are no accounts and no server, and it costs nothing.

**▶ Live app:** https://olyver103.github.io/drivelog/

---

## Contents
1. [Features](#features)
2. [Install on iPhone](#install-on-iphone)
3. [Quick start guide](#quick-start-guide)
4. [How consumption is calculated](#how-consumption-is-calculated)
5. [Technology](#technology)
6. [Project structure](#project-structure)
7. [Testing](#testing)
8. [Documentation](#documentation)
9. [Limitations](#limitations)

---

## Features

### ⛽ Fuel-ups
- Log date, odometer, liters, price per liter and total price.
- **Enter any two of liters / price per liter / total**; the app calculates the third.
- Mark the fill-up as a full tank or a partial fill-up.
- Fuel station name, pre-filled automatically when you are at a station you used before (GPS).
- **Receipt photo** from the camera or the photo library, compressed automatically.
- Warnings for a lower odometer than the previous entry or more liters than the tank holds.

### 🚗 Trips
- **Live trip:** tap *Začať jazdu* (Start trip) at the beginning and *Ukončiť jazdu* (End trip) at the end. The app records time, odometer and the GPS position of the start and end point.
- **Manual trip:** add a trip afterwards without GPS.
- Distance and duration are calculated automatically.
- A banner on the home screen shows when a trip is in progress.

### 📍 Places
- Save named places (e.g. *Domov* / Home, *Práca* / Work) with a radius.
- Trip start and end points are **matched to saved places automatically**, so trips appear as "Domov → Práca".
- Any trip point can be saved as a new place with one tap.

### 🏠 Dashboard
- Current odometer, average and last consumption, cost per km, km driven and fuel spent this month.
- Big buttons for starting a trip and adding a fuel-up, plus the last 5 entries.

### 📊 Statistics (30 days / 90 days / 12 months / all time)
- **Car and fuel:** average consumption and its trend, total fuel cost and liters, cost per km, average price per liter and its trend, km and days between fuel-ups, most used stations, monthly fuel spend.
- **Trips:** number of trips, total and average distance, longest trip, km per month, most frequent routes and destinations.
- **Habits:** trips by day of week and by hour, share of short trips (< 5 km), average trip duration, weekday vs. weekend km.

### 📋 History
- One timeline of all fuel-ups and trips grouped by month, with filters.
- Every entry can be opened, edited or deleted.

### ⚙️ Settings and data safety
- Edit the car profile, manage places, turn GPS on or off.
- **Backup** of all data, including photos, into one file (saved to Files / iCloud Drive) and **restore** from it.
- Delete all data.
- Demo data generator: creates 12 months of sample data to try out the statistics.

### General
- Works **offline** after the first load.
- Light and dark mode, follows the iPhone setting.
- Slovak user interface.

---

## Install on iPhone

1. Open **Safari** on the iPhone. It must be Safari; Chrome on iPhone cannot add web apps to the Home Screen properly.
2. Go to **https://olyver103.github.io/drivelog/**
3. Tap the **Share** button (the square with an arrow at the bottom of the screen).
4. Scroll down and tap **Add to Home Screen** (*Pridať na plochu*), then **Add**.
5. Open **DriveLog** from the Home Screen. It opens full screen like a normal app.
6. Allow **location access** when the app asks (needed for places and trip start/end points).

> 💡 Always open the app from the Home Screen icon, not from a Safari tab. The installed app has its own data storage.

The app also opens in any desktop browser, but GPS and the camera make most sense on a phone.

---

## Quick start guide

**1. Set up your car**
On first launch, enter the car's name, fuel type, tank size (optional) and the **current odometer reading**. Tap *Pokračovať* (Continue).

**2. Save your places** *(recommended)*
*Nastavenia → Miesta → Pridať aktuálnu polohu* (Settings → Places → Add current location). Do this at home and at work, and name them e.g. *Domov* and *Práca*.

**3. Record a trip**
- Before you drive: **▶ Začať jazdu** → check the odometer → *Začať jazdu*.
- After you arrive: tap the green banner or **⏹ Ukončiť jazdu** → enter the end odometer → *Ukončiť jazdu*.
- Forgot to start it? *História → ＋* lets you add a trip manually.

**4. Log a fuel-up**
**⛽ Tankovanie** → enter the odometer, liters and price (two of the three values are enough) → keep *Plná nádrž* (Full tank) on if you filled up completely → optionally add a receipt photo → *Uložiť* (Save).

**5. Check your statistics**
Open **Štatistiky**. Consumption appears after **two full-tank fuel-ups**.

**6. Back up regularly**
*Nastavenia → Zálohovať dáta* (Settings → Back up data) → save the file to Files or iCloud Drive. The app reminds you if the last backup is older than 30 days.

**Want to see it with data right away?**
*Nastavenia → Vygenerovať testovacie dáta* (Settings → Generate test data) fills the app with 12 months of sample trips and fuel-ups. Remove them with *Vymazať všetky dáta* (Delete all data) before real use.

---

## How consumption is calculated

DriveLog uses the **full-to-full method**, the most accurate way to measure real consumption:

```
consumption (l/100 km) = liters added since the previous full tank / km driven since then × 100
```

- Partial fuel-ups are added to the next full-tank segment.
- If a fuel-up was not recorded, mark the next one as *Predchádzajúce tankovanie chýba* (Previous fuel-up missing) so the incomplete segment is skipped.
- Averages are calculated as total liters ÷ total km, not as an average of averages.

---

## Technology

| Area | Choice |
|---|---|
| App type | Progressive Web App (PWA), installed to the iPhone Home Screen |
| Languages | HTML, CSS, JavaScript (ES modules), no framework, no build step |
| Data storage | IndexedDB in the browser, data never leaves the device |
| Offline | Service Worker caches all app files |
| Device features | Geolocation API (GPS), camera / photo library through file input |
| Charts | Chart.js 4 (bundled locally) |
| Hosting | GitHub Pages (free, HTTPS) |

**Why a web app and not a native iOS app?** A native app needs a Mac with Xcode and either a paid Apple Developer account ($99/year) or re-installing the app every 7 days. A PWA meets all the requirements at zero cost and without a Mac. See `docs/design.md`, decision T-1.

---

## Project structure

```
drivelog/
├── index.html              # app shell
├── manifest.webmanifest    # name and icons for "Add to Home Screen"
├── sw.js                   # service worker (offline, updates)
├── css/app.css             # iOS-style design, light and dark mode
├── js/
│   ├── main.js             # start-up, router, tab bar
│   ├── db.js               # IndexedDB storage
│   ├── ui.js  util.js      # shared UI and helper functions
│   ├── i18n/sk.js          # all Slovak UI texts
│   ├── services/           # data, GPS and photos, statistics, backup
│   └── views/              # screens: dashboard, history, stats, fuel, trip, settings
├── icons/                  # app icons
├── vendor/                 # Chart.js
├── tests/calc.test.html    # automated tests of the calculations
└── docs/                   # specification and technical design
```

---

## Testing

- **Automated tests** of all calculations (consumption, price calculation, statistics, place matching): 42 tests.
  Run them in the browser: **https://olyver103.github.io/drivelog/tests/calc.test.html**
- **End-to-end check** in a mobile browser: car setup, places, live trip with GPS, fuel-up with photo, statistics, backup and restore, offline start and dark mode.

---

## Documentation

- 📄 [Product specification](docs/spec.md): what the app does, functional requirements, business rules, acceptance criteria.
- 🛠 [Technical design](docs/design.md): architecture, data model, screens, decisions.

---

## Limitations

- A web app on iOS **cannot use GPS in the background**, so trips are recorded by tapping Start and End, not by tracking the route.
- Data lives only on the phone. Removing the app from the Home Screen or clearing Safari data deletes it, so **back up regularly**.
- One car, petrol or diesel only (by design for version 1.0).

---

*DriveLog v1.0.0 · Author: Oliver ([olyver103](https://github.com/olyver103))*
