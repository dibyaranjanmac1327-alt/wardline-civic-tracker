# Wardline Road Safety — Chrome Extension (Manifest V3)

Shows corporation-verified potholes, waterlogging, and unlit streets directly on **Google Maps** and in your Chrome toolbar. Once staff marks an issue as **Resolved**, it clears from Google Maps automatically on the next 30-second sync.

## Install Locally (1 minute)
1. Open `chrome://extensions` in Chrome, Brave, or Edge.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the **Wardline Road Safety** icon in your toolbar (toggle **Rainy day** / **Night driving**, or switch between `civic-tracker.fly.dev` and `localhost:3000`).
5. Open `https://www.google.com/maps` — a collapsible **Wardline Road Safety** hazard widget appears automatically in the bottom-right corner.

## Public API Used
- `GET /api/public/hazards?lat=&lng=&radiusKm=` (CORS enabled, zero personal data exposed).
