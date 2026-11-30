[spec.md](https://github.com/user-attachments/files/35644089/spec.md)
# DriveLog – Product Specification

| | |
|---|---|
| **Version** | 1.0 (MVP) |
| **Status** | Draft for review |
| **Owner** | Oliver |
| **Date** | 2026-11-30 |
| **Related** | `design.md` (technical design) |

---

## 1. Purpose

DriveLog is a personal iPhone app for keeping a **trip log and fuel log for one car**. Its goal is to give the owner a clear **personal overview** of the car's consumption, running costs, trips and driving habits.

It is **not** a formal business trip log. It does not need to meet legal or tax requirements and has no employer reimbursement features.

## 2. Goals and non-goals

### 2.1 Goals
- Record a fuel-up in **under 30 seconds** at the pump.
- Record a trip with **minimal typing**: odometer readings plus automatic GPS points.
- Calculate **real fuel consumption** (l/100 km) and **cost per km** automatically.
- Show **basic statistics** about the car, trips and driving habits.
- Run **locally on the iPhone**, work **offline**, and cost **nothing** (no paid accounts or services).

### 2.2 Non-goals (out of scope for MVP)
- Multiple vehicles.
- Electric or hybrid charging (kWh).
- Business vs. private trip classification, trip purpose, employer reports.
- Export to CSV/PDF.
- Continuous GPS route tracking (recording the path driven).
- Other car costs (service, insurance, vignette, car wash).
- Reminders (MOT/STK, insurance, oil change).
- Cloud sync, user accounts, sharing between devices.
- Push notifications.

## 3. Users and context

- **Single user:** the owner, on their own iPhone.
- **Context of use:** standing at a fuel pump or sitting in the car before or after driving, often one-handed, sometimes with poor mobile signal.
- **Regional settings:** Slovakia. Currency **EUR**, distances in **km**, volume in **liters**, decimal comma (`1,659 €/l`), date format `DD.MM.YYYY`, 24h time.

## 4. Glossary

| Term | Meaning |
|---|---|
| **Odometer** | Total km reading on the car's dashboard (tachometer). |
| **Fuel-up** | One refuelling event at a station. |
| **Full tank** | A fuel-up where the tank was filled completely (the pump stopped automatically). |
| **Partial fuel-up** | A fuel-up where the tank was not filled completely. |
| **Trip** | One drive from a start point to an end point, with start and end odometer readings. |
| **Place** | A named location saved by the user (e.g. Home, Work) with a radius, used to auto-label GPS points. |
| **Consumption** | Liters used per 100 km, calculated with the full-to-full method (see 7.1). |

## 5. Functional requirements

### 5.1 Car profile (one car)

**FR-1.** The user can create and edit one car profile with these fields:

| Field | Required | Notes |
|---|---|---|
| Name / nickname | Yes | e.g. "Octavia" |
| Make and model | No | |
| License plate | No | |
| Fuel type | Yes | Petrol or Diesel |
| Tank capacity (l) | No | Used only to validate fuel-ups (see FR-6) |
| Initial odometer (km) | Yes | Reading when the user starts using the app |

**FR-2.** On first launch, the app shows a short setup that asks for the car profile before anything else.

### 5.2 Fuel-ups

**FR-3.** The user can add a fuel-up with these fields:

| Field | Required | Default / notes |
|---|---|---|
| Date and time | Yes | Now |
| Odometer (km) | Yes | Empty. The last known odometer is shown as a hint. |
| Liters | Yes | |
| Price per liter (€) | One of the two | Entering two of {liters, price/l, total} calculates the third |
| Total price (€) | One of the two | |
| Full tank | Yes | Default **on** |
| Station | No | Free text. Pre-filled from the last fuel-up's station if the current GPS position is within 200 m of it. |
| GPS location | No | Captured automatically if permission is granted |
| Receipt photo | No | From the camera or photo library, max 1 photo |
| Note | No | Free text |

**FR-4.** The app automatically calculates the third value from any two of liters, price per liter and total price, rounded to 3 decimals for price/l and 2 decimals for the total.

**FR-5.** The user can view, edit and delete any fuel-up. Deleting asks for confirmation.

**FR-6.** Validation:
- The odometer must be greater than the previous fuel-up's or trip's odometer by date. Otherwise the app shows a warning; the user can still save.
- If tank capacity is set, liters greater than the tank capacity show a warning.
- Liters and prices must be greater than 0.

**FR-7.** The receipt photo can be opened full screen from the fuel-up detail and removed or replaced.

### 5.3 Trips

**FR-8.** The user can record a trip in **two steps** (live mode):
1. **Start trip:** the user taps *Start trip*. The app pre-fills the start odometer from the last known value (editable) and captures the GPS position and time.
2. **End trip:** the user taps *End trip* and enters the end odometer. The app captures the GPS position and time.

While a trip is in progress, the home screen shows an "in progress" banner with the start time and start place.

**FR-9.** The user can also add a trip **manually afterwards**, without GPS: date, start time, end time (optional), start and end odometer, start and end place (free text or chosen from saved Places).

**FR-10.** Trip fields:

| Field | Source |
|---|---|
| Start date and time | Auto (live) or manual |
| End date and time | Auto (live) or manual |
| Start odometer, end odometer | User (start pre-filled) |
| Distance (km) | Calculated: end − start |
| Start point, end point | GPS coordinates (live mode), optional |
| Start place, end place | Auto-matched to a saved Place, otherwise "Unknown place"; editable |
| Note | Optional |

**FR-11.** GPS capture must not block the user. If no position is available within 10 seconds, or permission is denied, the trip is saved without coordinates and the place stays editable.

**FR-12.** The app does **not** track the route continuously and does **not** run in the background. GPS is read only when the user taps Start or End.

**FR-13.** The user can view, edit and delete trips. An unfinished trip can be cancelled.

**FR-14.** Validation: the end odometer must be greater than the start odometer. If a trip's distance is over 1500 km, the app shows a warning.

### 5.4 Places

**FR-15.** The user can save named Places (e.g. Home, Work, Parents). Each Place has a name, GPS coordinates and a radius (default 150 m).

**FR-16.** A Place can be created in three ways:
- from the current position,
- from a trip's start or end point ("Save as place"),
- by choosing a point on a map *(nice to have)*.

**FR-17.** When a GPS point falls inside a Place's radius, it is labelled with that Place. If several Places match, the nearest one wins.

**FR-18.** Editing a Place re-labels existing trips that have no manually set label.

### 5.5 Home screen (dashboard)

**FR-19.** The home screen shows:
- the car name and current odometer (the highest known reading),
- a **Start trip** / **End trip** button (primary action),
- an **Add fuel-up** button,
- key figures: average consumption (all time), last consumption, cost per km (last 90 days), km driven this month, fuel spent this month,
- the last 5 entries (fuel-ups and trips in one timeline).

### 5.6 History

**FR-20.** A combined timeline of fuel-ups and trips, newest first, grouped by month, with filters *All / Fuel-ups / Trips*.

### 5.7 Statistics

**FR-21.** A Statistics screen with a period selector (*30 days / 90 days / 12 months / All time*) and three sections.

**Car and fuel**
- average consumption (l/100 km) for the period, plus a trend chart per full-to-full segment,
- total fuel cost and total liters,
- cost per km (fuel only),
- average price per liter, plus a trend chart,
- average km between fuel-ups and average days between fuel-ups,
- most used fuel stations (top 3),
- monthly fuel spend (bar chart).

**Trips**
- number of trips, total and average distance,
- the longest trip,
- km per month (bar chart),
- top 5 routes (start place → end place pairs) by count, with average distance and duration,
- top places (most frequent destinations).

**Habits**
- trips by day of week (bar chart),
- trips by hour of day when the trip started (bar chart),
- share of short trips (< 5 km) vs. longer trips,
- average trip duration,
- weekday vs. weekend km.

**FR-22.** If there is not enough data for a statistic (e.g. fewer than 2 full fuel-ups for consumption), the app shows "Not enough data yet" with a hint, never an error or `NaN`.

### 5.8 Settings

**FR-23.** Settings include:
- edit car profile,
- manage Places,
- GPS on/off for trips and fuel-ups,
- **back up data** (download one file with all data, including photos),
- **restore from backup** (replaces all data after confirmation),
- delete all data (double confirmation),
- app version and info.

> **Decision D-1:** Export was explicitly not requested. Backup/restore is still included because all data lives only on the phone. Without it, losing or replacing the phone, or iOS clearing website data, would mean losing all records. This is a data-safety feature, not a reporting feature.

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| **NFR-1** | Runs on iPhone in Safari, installed to the Home Screen ("Add to Home Screen"), full screen without browser bars. iOS 17 or newer. |
| **NFR-2** | Works fully **offline** after first load. GPS works offline; place names come from saved Places, not online lookups. |
| **NFR-3** | All data is stored **only on the device**. Nothing is sent to any server. |
| **NFR-4** | **Zero cost:** no paid developer account, no paid hosting, no paid APIs, no Mac required. |
| **NFR-5** | Adding a fuel-up takes at most 4 taps plus typing the numbers. Numeric fields open the numeric keypad. |
| **NFR-6** | Screens open in under 300 ms with 5 years of data (~1500 trips, ~300 fuel-ups). |
| **NFR-7** | Usable one-handed: primary buttons in the bottom half of the screen, tap targets ≥ 44 pt. |
| **NFR-8** | Supports iOS light and dark mode. |
| **NFR-9** | UI language: **Slovak** (Decision D-2). All UI strings are kept in one file so an English version can be added later. |
| **NFR-10** | Receipt photos are compressed so one photo takes ≤ 300 KB. |

## 7. Business rules and calculations

### 7.1 Fuel consumption (full-to-full method)

Consumption is calculated only between **two full-tank fuel-ups**:

```
consumption (l/100 km) = (sum of liters of all fuel-ups after full tank A, up to and including full tank B)
                          / (odometer B − odometer A) × 100
```

- Partial fuel-ups between A and B are added to the liters of segment A→B.
- The first full-tank fuel-up only opens the first segment; it has no consumption of its own.
- If a fuel-up is marked as "missed" (a fuel-up that was never entered), the segment is broken and excluded. *(Nice to have: a "previous fuel-up missing" flag on a fuel-up.)*
- **Average consumption for a period** = total liters / total km over all segments that end in the period. This is not an average of averages.

### 7.2 Cost per km
```
cost per km = fuel cost in complete segments / km in those segments
```

### 7.3 Current odometer
The highest odometer value from the car profile, all fuel-ups and all trips.

### 7.4 Rounding and display
- Consumption: 1 decimal (`6,4 l/100 km`)
- Price per liter: 3 decimals (`1,659 €`)
- Money: 2 decimals (`54,20 €`)
- Distance: whole km in lists, 1 decimal in trip detail only if the user entered decimals

### 7.5 Trip duration
End time − start time. Not shown if the end time is missing (manual entry without an end time).

## 8. User stories and acceptance criteria

**US-1 – First launch**
*As a new user I want to set up my car so that the app knows the starting odometer.*
- Given the app is opened for the first time, when I complete the setup, then the dashboard shows my car name and initial odometer.

**US-2 – Fuel-up at the pump**
*As a driver I want to log a fuel-up quickly so I don't hold up the queue.*
- Given I'm on the dashboard, when I tap *Add fuel-up*, enter odometer, liters and total price and tap *Save*, then the fuel-up appears in history, with price per liter calculated.
- Given there is a previous full-tank fuel-up and I save a new full-tank one, then the dashboard's "last consumption" updates.

**US-3 – Receipt photo**
- Given I'm adding a fuel-up, when I tap *Add photo*, then I can take a photo with the camera or choose one from my library, and it is shown as a thumbnail.

**US-4 – Live trip**
- Given no trip is in progress, when I tap *Start trip*, then the start odometer is pre-filled, GPS is captured and the "in progress" banner appears.
- Given a trip is in progress, when I tap *End trip* and enter the end odometer, then the trip is saved with distance, duration and start and end places.
- Given I'm at a saved Place "Work", when I end a trip, then the end place shows "Work".

**US-5 – No GPS**
- Given GPS permission is denied, when I start or end a trip, then the trip is saved without coordinates and without error messages that block me.

**US-6 – Statistics**
- Given I have at least 2 full-tank fuel-ups, when I open Statistics, then I see average consumption and a consumption trend.
- Given I have fewer, then I see "Not enough data yet".

**US-7 – Backup**
- Given I have data, when I tap *Back up data*, then a file is saved through the iOS share sheet (e.g. to Files or iCloud Drive).
- Given a backup file, when I restore it on a new phone, then all fuel-ups, trips, places and photos are back.

**US-8 – Offline**
- Given the app was opened at least once, when I'm in airplane mode, then the app opens and I can add fuel-ups and trips.

## 9. Constraints and known limitations

- **No background tracking.** A web app on iOS cannot read GPS when it's closed or the screen is off. Trips are therefore recorded by Start/End taps.
- **No automatic trip detection** (e.g. connecting to the car's Bluetooth). This is not possible without a native app.
- **Storage on the phone:** if the user removes the app from the Home Screen or clears Safari website data, the data is deleted. Regular backups are the protection (see D-1).
- **GPS permission** may be asked again by iOS when the app restarts; this is iOS behaviour.

## 10. Future ideas (not in MVP)

- Other car costs (service, insurance, vignette) and total cost of ownership.
- Reminders for MOT/STK and emission checks, insurance, oil change.
- CSV export.
- Multiple cars.
- Picking a Place on a map.
- English UI.

## 11. Open questions

None blocking. Decisions D-1 (backup) and D-2 (Slovak UI) can be changed during review.
