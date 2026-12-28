# Wardline — Civic Issue Tracker

Civic issue reporting with explainable duplicate detection (geo-buckets + text similarity), configurable department/SLA routing, and reversible merge/split moderation.

## Architecture
- TanStack Start + React 19, Tailwind v4, Chart.js. File routes live in `src/routes/`.
- `src/routes/index.tsx`: landing page with live duplicate cluster preview.
- `src/routes/report.tsx`: resident report submission (`?code=` report lookup) with live duplicate detection and map pin picker.
- `src/routes/staff.tsx`: municipal staff desk (`?tab=issues|moderation|map`, `?issue=`) with merge, split, dismissal, SLA tracking, and audit history.
- `src/routes/rules.tsx`: configurable category → department → SLA rules matrix + Chart.js deduplication analytics.
- `src/lib/duplicates.ts`: pure 3×3 geo-bucket, Haversine distance, synonym-aware text similarity, and pair scoring engine.
- `src/lib/routing.ts`: pure rule resolver, SLA snapshot timer, and earliest-report SLA anchor recomputation.
- `src/lib/store.tsx`: React context + `localStorage` persistence with pure tested reducers.
- `src/lib/seed.ts` & `src/lib/photos.ts`: illustrative ward seed data and offline SVG photo previews.

## Conventions
- Status colors always appear with an icon and label.
- Fonts: `Bricolage Grotesque` (display), `Plus Jakarta Sans` (body), `JetBrains Mono` (metadata, bucket IDs, scores).
- Run `pnpm test`, `pnpm typecheck`, and `pnpm build`.
