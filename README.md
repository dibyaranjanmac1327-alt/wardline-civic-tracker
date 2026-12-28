# Wardline

**Civic issue tracking with duplicate detection.**

Wardline is a public reporting portal for residents and a moderation desk for municipal staff. Residents report local issues with photos and locations. Wardline suggests likely duplicates and routes each issue to a department.

## Why Wardline

Several residents can report the same pothole or water leak. Wardline helps staff spot those overlaps and send each issue to a department, while keeping their moderation decisions reversible.

## How it works

```mermaid
flowchart TD
    A[Resident reports an issue<br/>with photos and location] --> B[Compare nearby location buckets<br/>and text similarity]
    A --> C[Apply SLA routing rules]
    B --> D[Duplicate candidates]
    C --> E[Department]
    D --> F[Moderation desk]
    F --> G[Merge or split reports]
    G --> H[Audit view]
    H -. reverse an action .-> F
```

1. **Report:** a resident describes a local issue and adds photos and a location.
2. **Match:** Wardline proposes possible duplicates from nearby reports with similar text.
3. **Route:** configurable SLA rules assign the issue to a department.
4. **Moderate:** staff merge or split reports, with an audit view and the option to reverse changes.

## Who uses it

| User | What they do |
| --- | --- |
| Residents | Report local issues through the public portal |
| Municipal staff | Moderate reports through the merge, split and audit views |

```mermaid
flowchart LR
    R[Residents] --> P[Public portal]
    P --> W[(Wardline reports)]
    W --> M[Moderation desk]
    S[Municipal staff] --> M
```

## Features

- **Issue reporting:** residents can report potholes, broken streetlights, missed garbage pickup, water leaks, drainage problems and other local issues.
- **Duplicate detection:** candidate duplicates are proposed using nearby location buckets and text similarity.
- **Department routing:** configurable SLA rules route issues to departments.
- **Moderation and audit:** staff can merge and split reports, reverse those actions and review them in an audit view.

## Tech stack

- TanStack Start and React 19
- TypeScript
- Tailwind CSS v4
- Chart.js
- Vitest

## Getting started

You'll need [pnpm](https://pnpm.io/) installed.

```bash
pnpm install
pnpm dev
```

The app runs at <http://localhost:3000>.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm typecheck` | Run the TypeScript check |
| `pnpm test` | Run unit tests for bucketing, similarity, routing and merge/split |
| `pnpm build` | Create a production build |
