# Zoryn

A personal, phone-first progressive web application for calm, flexible life planning.

Zoryn connects goals and milestones, flexible daily and weekly planning, habit building and reduction, a record of unplanned accomplishments, vision boards and inspiration, prioritized shopping and lightweight purchase budgeting, and notes/reflection/progress reviews.

## Design concept

Refined botanical journal: warm, nature-inspired, soft, calm, personal, and aesthetically cohesive.

- Background: warm ivory `#FAF7F2`
- Surface: soft white `#FFFDFA`
- Primary: forest green `#355747`
- Secondary surface: pale sage `#DCE6D8`
- Accent: dusty pink `#EBCDD2`
- Main text: cocoa brown `#4B3832`

## Tech stack

- React 19 + TypeScript + Vite
- React Router
- Tailwind CSS v4
- Dexie (IndexedDB) for structured data and image blobs
- Zod for schema validation
- Vite PWA plugin (installable, offline shell)
- Vitest + React Testing Library
- Playwright (critical browser workflows)

## Local-first

Single-user, local-first. No account or cloud service required. Core CRUD and planning work offline after initial successful loading. No cross-device sync in this release.

Browser data can be lost. Use Export/Backup — it is not a permanent backup.

## Getting started

### Prerequisites
Node.js (v20+) and npm.

### Install
```bash
npm install
```

### Run dev server
```bash
npm run dev
```
Open the local URL shown (typically http://localhost:5173).

### Type check
```bash
npx tsc --noEmit
```

### Run tests
```bash
npx vitest run
```

### Production build
```bash
npm run build
```

### Preview production build
```bash
npm run preview
```

### Playwright browser tests
```bash
npx playwright install
npx playwright test
```

## Project structure

```
docs/            SPEC.md, IMPLEMENTATION_PLAN.md, PROGRESS.md, this README
src/
  components/    Reusable UI components (buttons, cards, inputs, nav)
  db/            Dexie database definition, migrations, seed helpers
  hooks/         Data and UI hooks
  lib/           Zod schemas, utilities, constants, design tokens
  pages/         Route pages (Today, Planner, Capture, Vision, Goals, Habits, Shopping, Review, Notes, Settings)
  routes/        Router configuration
  App.tsx        App root
  main.tsx       Entry point
  index.css      Tailwind imports + design tokens
```

## Storage model

All user data lives in IndexedDB via Dexie. Entities include: life areas, goals, milestones, tasks, habit definitions/logs, accomplishments, notes, capture items, boards/memberships, shopping details, budgets/memberships, attachments.

Data persists across reloads in the same browser. It is NOT synced across devices and is NOT a permanent backup — browser data can be cleared.

## Backup and restore

Export all user data (including image attachments) as a portable ZIP containing JSON and image files. Import runs schema validation and shows a confirmation preview before restoring. See docs/SPEC.md for replace/restore semantics.

Always export before clearing browser data or uninstalling.

## Limitations

- No AI / chatbot / model integrations (out of scope).
- No native/hybrid mobile packaging (out of scope). PWA installable instead.
- No cross-device sync (out of scope).
- No guaranteed closed-app scheduled reminders.
- No live exchange-rate service (manual rate only).
- No automatic price tracking.
- Not a full accounting, banking, debt, or investment app.

## License

Personal use.
