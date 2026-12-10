# Haven — Personal Safety Web Companion (PWA)

Haven is a calm, mobile-first women’s safety web application and Progressive Web App (PWA) built with zero external runtime dependencies using semantic HTML5, CSS design tokens, modular ES2022+ JavaScript, a service worker, and a lightweight Node.js server.

## Features

1. **Home Dashboard (`#home`)** — Prominent, high-contrast SOS action, live location/timer/contact status summary, and quick shortcuts.
2. **SOS Countdown & Honest Status Flow** — Cancelable countdown (`3s`, `5s`, or `10s`, plus `Esc` cancel) followed by a transparent status screen showing whether the alert was prepared locally in **Demo Mode** or confirmed by a configured server relay. Includes deliberate actions to copy the alert, invoke the device Share sheet, open SMS composer links (`sms:...`), fetch/attach location, or retry relay delivery.
3. **Trusted Contacts (`#contacts`)** — Add, edit, remove, validate, and toggle trusted contacts stored locally in `localStorage`. Includes a clear empty state and never preloads fake contacts.
4. **Location Sharing (`#location`)** — Requests `navigator.geolocation` only on explicit user action, checks permission state, displays coordinates, accuracy, and an OpenStreetMap share link, and handles denied/unavailable/timeout/insecure-context states cleanly.
5. **Safety Check-In Timer (`#timer`)** — Preset (`15`, `30`, `60` min) or custom (`1–480` min) timers persisted by target timestamp, with **I'm Safe — Check In Now**, **+10 min**, **Cancel**, and an **Overdue** state if time expires while the tab is open.
6. **Safety Guide (`#guide`)** — Practical personal safety guidance and explicit region-aware emergency number advice without guessing a user's jurisdiction.
7. **Settings & Privacy (`#settings`)** — Configure countdown duration, Demo Mode vs. relay mode, optional **foreground-only** shake trigger (`DeviceMotionEvent`), browser notifications, JSON export, and full local data reset.

## Setup & Run Instructions

### Prerequisites
- Node.js `>= 20.0.0` (verified with `v26.15.0`)
- No `npm install` step is required; there are zero external dependencies.

### Start the App
```bash
npm start
```
Then open `http://127.0.0.1:3000` in a browser.

> **Geolocation & Service Worker Note:** Browsers allow Geolocation and Service Workers on `http://127.0.0.1` / `http://localhost` for local development. In production deployment, serve over **HTTPS** so mobile browsers permit Geolocation, `DeviceMotionEvent`, and PWA installation.

### Run Checks & Tests
```bash
npm run check
```
or
```bash
npm test
```

## Optional Server Relay Configuration

By default, Haven runs strictly in **Local Demo Mode** and never pretends an alert was sent automatically. If you connect a real messaging gateway (such as an SMS or notification webhook), copy `.env.example` and provide environment variables on the server:

- `PORT` (default `3000`)
- `HOST` (default `127.0.0.1`)
- `ALERT_WEBHOOK_URL` — Server-side HTTPS endpoint that accepts `POST` JSON payloads `{ triggeredBy, createdAt, message, mapUrl, coords, recipients }` and delivers notifications.
- `ALERT_WEBHOOK_TOKEN` — Optional Bearer token sent server-to-server in the `Authorization` header. **Never put secrets or tokens in client-side JavaScript.**

## Privacy & Local Storage

All user data stays in `localStorage` on the device:
- `haven.v1.contacts` — Saved trusted contacts and selection state
- `haven.v1.settings` — Countdown duration, Demo Mode preference, shake settings, notification toggle, optional SOS note
- `haven.v1.timer` — Active/expired/completed check-in timer state
- `haven.v1.lastLocation` — Most recently fetched coordinates (only if requested; can be cleared anytime)
- `haven.v1.activityLog` — Last 25 local events

## Browser Platform Limitations

- **No silent SMS or emergency dialing:** Websites cannot silently send SMS messages or call emergency services. SMS handoff links open the phone's messaging app so the user can review and press Send.
- **No background shake detection:** `DeviceMotionEvent` only works while the browser tab is open in the foreground on devices with motion hardware (and requires user permission on iOS Safari).
- **Timers require an open tab:** If the browser or tab is closed or suspended by the OS, a browser tab cannot reliably fire notifications or trigger actions at expiration.
- **Offline behavior:** Static assets cache via `public/sw.js` for offline access to contacts, timer, guide, and SMS links, while online map tiles and any configured server relay require internet connectivity.
