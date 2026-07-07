# Pollen Radar

Pollen Radar is a Next.js app with an old-school radar interface for monitoring pollen and air-quality risk around a selected location. It uses browser geolocation, manual coordinate input, a city fallback search, a typed `/api/pollen` proxy, Open-Meteo Air Quality data, and a mock mode for development.

## Features

- Full-screen dark radar display with green range rings, 30-degree radials, rotating sweep, glow trails, user marker, and animated pollen particles.
- Geolocation support with Tallinn, Estonia fallback.
- Manual latitude/longitude input and city lookup.
- Radius selector for 5, 10, 25, and 50 km.
- Pollen filters, labels toggle, particle/zone mode, air-quality overlay, and refresh controls.
- Details panel with pollen levels, dominant pollen type, risk level, PM2.5, PM10, European AQI, and update time.
- API route with coordinate validation, nine nearby sample points, risk scoring, Open-Meteo proxying, 20-minute in-memory cache, and mock fallback.

## Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Mock Mode

Use the in-app mock mode toggle, or set:

```bash
POLLEN_MOCK=true
```

The client also accepts `NEXT_PUBLIC_POLLEN_MOCK=false` in `.env.example`, though the UI toggle is the fastest way to switch.

## Data Source

Live data comes from the Open-Meteo Air Quality API:

`https://air-quality-api.open-meteo.com/v1/air-quality`

Requested variables include alder, birch, grass, mugwort, olive, ragweed pollen, European AQI, PM10, PM2.5, ozone, and nitrogen dioxide.

This app is informational only and not medical advice.
