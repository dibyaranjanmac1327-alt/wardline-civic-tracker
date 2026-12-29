# Wardline — Civic Issue Tracker with Duplicate Detection

**Live site:** https://civic-tracker.fly.dev/  
**Try demo tools:** https://civic-tracker.fly.dev/report?demo=1

![Wardline merge and split animation](public/merge-demo.gif)

---

## The Problem
When a pothole, broken streetlight, or missed garbage pickup goes unfixed, dozens of residents report the exact same problem. Municipal staff get buried in duplicate tickets, real backlogs are hidden, and auto-closing duplicates silently drops mistakes when two separate problems get lumped together.

**Wardline** keeps every original resident submission intact, groups nearby duplicates transparently, routes issues to the right department with a service deadline, and lets staff **merge or split at any time** with a full audit log.

---

## Screenshots & Guided Demo Path
1. **Submit a duplicate:** Open `/report?demo=1` (includes **Demo tools**, English / ଓଡ଼ିଆ / हिन्दी language toggle, live GPS + Google Maps / Satellite views, and plain *"Is this the same problem?"* prompts).
2. **Review the match:** Open `/staff` → click **Try as demo staff (sample data only)** → open the **Moderation queue** tab to compare photos, distance, and matched keywords.
3. **Merge or split it:** Merge a pair (earliest SLA deadline stays anchored!) or open **Issues** and click **Split into new issue**.

> Live preview animation: [`public/merge-demo.gif`](public/merge-demo.gif).  
> Additional UI screenshots can be captured from the deployed site into `docs/` and linked here.

---

## Duplicate Scoring Formula
The home page, unit tests, and server backend all share the exact same scoring function (`computeWeightedScore` in [`src/lib/duplicates.ts`](src/lib/duplicates.ts) and mirrored in [`server-api.mjs`](server-api.mjs)):

```text
rawScore = 0.54 × textSimilarity + 0.38 × proximity + 0.08 × categoryMatch

if (textSimilarity < 0.20 && distanceMeters >= 25):
    finalScore = rawScore × 0.55    # low-text safeguard prevents false matches
else:
    finalScore = rawScore

candidate flagged when finalScore >= 0.48 (within 350 m / 3×3 ~150 m grid cells)
```

- **Worked example** (shown live on the home page):
  - Location proximity = `92%` (`0.92`)
  - Text similarity = `37%` (`0.37`)
  - Category match = `100%` (`1.00`)
  - Score = `0.54 × 0.37 + 0.38 × 0.92 + 0.08 × 1.00` = `0.6294` ≈ **`63%`**
- **Low-text safeguard:** Two same-category issues with different landmarks and under 20% text overlap (such as `ISS-101` Metro Gate 2 vs `ISS-102` Market Circle Bus Stop) are dampened by 45% so they are **not** falsely flagged.

---

## Architecture
- **Frontend:** TanStack Start, React 19, TypeScript, Tailwind CSS v4, Chart.js.
  - `/` — Landing page with guided 3-step demo path, live scoring check, and merge/split GIF.
  - `/report` — Resident portal (Photo → Location → Category → Description), English / Odia / Hindi switcher, real-time GPS + Google Maps / Satellite / Ward Pins switcher, place search, and public report status lookup.
  - `/staff` — Protected staff desk (`Issues`, `Moderation queue`, `Ward map & SLA`). Includes an 8-second session-check timeout with Retry, plus **Try as demo staff (sample data only)**.
  - `/rules` — Publicly readable matching formula explainer, department routing matrix, deduplication chart, and ward SLA snapshot (editing requires staff sign-in).
- **Backend & Storage:** Zero-dependency Node HTTP server ([`server.mjs`](server.mjs) + [`server-api.mjs`](server-api.mjs)) used identically in production (Fly.io Docker) and Vite dev middleware.
  - **Shared persistence:** Demo data is stored on a shared server (`WARDLINE_DB_PATH`, default `data/wardline-db.json`, written atomically via temp file + rename).
  - **Auth & privacy:** `scrypt` password hashing, `timingSafeEqual`, HMAC-signed `HttpOnly; SameSite=Lax` cookies. All `/api/staff/*` routes require sign-in (`401`). All `/api/public/*` routes strip resident names, emails, phones, bucket codes, and match percentages.
  - **Admin-only reset:** `POST /api/staff/reset` requires the full `admin` role (`403` for demo staff), letting you restore sample data before each judging round without letting visitors wipe it.

---

## Run Locally
```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm typecheck      # TypeScript check
pnpm test           # Vitest unit tests
pnpm build          # Production client + SSR build
```

Optional environment variables (`.env` locally, or Fly.io secrets in production):
- `STAFF_USERNAME` (default: `staff`)
- `STAFF_PASSWORD` (default: `wardline-2026`)
- `SESSION_SECRET` (random per boot if omitted)
- `WARDLINE_DB_PATH` (default: `data/wardline-db.json`; mount a Fly volume at `/data` and set `/data/wardline-db.json` for persistence across restarts)
- `VITE_GOOGLE_MAPS_API_KEY` (optional: upgrades map preview to the full interactive Google Maps JS SDK + Google Geocoding)

---

## Limitations
- **File-backed JSON store:** Great for a hackathon and single-instance deployments, not designed for multi-region concurrent writes.
- **Single shared admin + demo role:** No per-department RBAC, SSO, or password-reset flow yet.
- **Text + location matching only:** Does not yet compare photo embeddings / perceptual hashes.
- **Geocoding:** Out-of-the-box place search and reverse geocoding rely on free public endpoints (Photon + BigDataCloud + Nominatim) unless `VITE_GOOGLE_MAPS_API_KEY` is provided.
- **Data is illustrative:** Sample wards, issues, and offline SVG photos represent Bhubaneswar civic workflows.

---

## Next Steps
1. Migrate the JSON server store to **PostgreSQL / PostGIS** (or Supabase) with object storage (S3/R2) for uploaded resident photos.
2. Add **per-ward and per-department staff accounts** with role-based permissions and audit attribution.
3. Add **perceptual image hashing / visual embeddings** alongside location buckets and text similarity to catch duplicate photos with sparse descriptions.
4. Add **SMS / WhatsApp / email status notifications** when an issue is assigned, merged, split, or resolved.
5. Add full **Odia & Hindi localization** across the tracker receipt, footer, and public status timeline.

---

## Copyright & Contact
© 2026 **Wardline** · Built by **Dibya Ranjan Sahoo**. All rights reserved.  
For further info, feedback, or collaboration: **dibyaranjan1327@gmail.com**
