# Wardline — Civic Issue Tracker with Duplicate Detection

A public civic reporting portal and municipal moderation desk. Residents report local issues (potholes, broken streetlights, missed garbage pickup, water leaks, drainage) with photos and locations. Wardline proposes duplicate candidates from nearby location buckets and text similarity, routes issues to departments using configurable SLA rules, and gives staff a reversible merge, split, and audit view.

**Stack:** TanStack Start, React 19, Tailwind CSS v4, Chart.js, TypeScript, Vitest.

## Run locally
```bash
pnpm dev          # http://localhost:3000
pnpm typecheck    # TypeScript check
pnpm test         # Unit tests for bucketing, similarity, routing, merge/split
pnpm build        # Production build
```
