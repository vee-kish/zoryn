# Zoryn — Implementation Plan

Staged implementation checklist. Work in vertical slices; finish and verify one slice before moving to the next.

## Stage 1 — Workspace inspection, specification, schema, app shell
- [x] Initialize Vite + React + TypeScript project
- [x] Install dependencies (dexie, zod, react-router-dom, tailwindcss, vite-plugin-pwa, vitest, playwright, etc.)
- [x] Create docs/SPEC.md, docs/IMPLEMENTATION_PLAN.md, docs/PROGRESS.md, README.md
- [x] Configure Tailwind CSS v4 with botanical design tokens
- [x] Configure Vite PWA plugin (manifest, icons, offline shell)
- [x] Set up Dexie database with schema versioning + migration approach
- [x] Define Zod schemas for all entities
- [x] Build app shell + botanical-themed navigation (Today / Planner / Capture / Vision / More)

## Stage 2 — Persistent tasks, Today, planner, and Done log
- [ ] Task entity + Dexie store + Zod validation
- [ ] Create task (title, notes, category, priority, goal/milestone links, optional time/duration/deadline)
- [ ] Today screen: planned vs completed vs additional accomplishments
- [ ] Planner: inbox/unscheduled, selected planning day, weekly view
- [ ] Schedule/reschedule task, return to inbox, mark cancelled
- [ ] Done log: "Log something I did" (unplanned accomplishment)
- [ ] Reflection: "What changed today?"
- [ ] Tests: dates and planning-day handling

## Stage 3 — Goals and milestone/task relationships
- [ ] Life area entity
- [ ] Goal entity + statuses + priority + dates
- [ ] Milestone entity linked to goal
- [ ] Link tasks to goals/milestones
- [ ] Progress calculation (task-based, explicit, honest)
- [ ] Goals list and detail views
- [ ] Flexible planning horizons (yearly/quarterly/monthly/weekly/daily), none required

## Stage 4 — Habits and truthful analytics
- [ ] Habit definition (build/reduce, schedule, tracking method, target, dates, state)
- [ ] Habit check-in logging (yes/no, count, duration, max limit, occurrence)
- [ ] Success semantics per method (Successful/Unsuccessful/Unrecorded/Skipped/Not scheduled/Paused)
- [ ] Habit analytics: completed vs due, consistency, totals/trends, streaks
- [ ] Missing-data handling (future days not missed, history not erased)
- [ ] Link task completion to habit update (explicit action, no duplicates)
- [ ] Tests: habit schedule/target calculations

## Stage 5 — Capture inbox, image storage, vision boards
- [ ] Capture item entity + inbox
- [ ] Image upload + Dexie blob storage
- [ ] Boards + board memberships
- [ ] Vision board views (image-led, stable layouts)
- [ ] Item on multiple boards
- [ ] "Create goal from this item"
- [ ] Link import: paste URL, validate, save even if extraction fails, manual fallback

## Stage 6 — Shopping and budget calculations
- [ ] Shopping details entity
- [ ] Budget entity + memberships
- [ ] Quantity × unit price, shipping/other charges, estimate vs actual
- [ ] Unknown prices reported, not zero
- [ ] Currency separation (no summing mixed currencies without manual FX)
- [ ] Manual exchange rate for KES estimate

## Stage 7 — Notes and review
- [ ] Notes/reflections entity with optional links
- [ ] Review view: goal progress, task completion, accomplishments, habit consistency, shopping
- [ ] Weekly reflection

## Stage 8 — Backup/restore and PWA offline behavior
- [ ] Export all data incl. images (ZIP: JSON + images)
- [ ] Import with schema validation + preview
- [ ] Replace/restore semantics, no silent duplicates
- [ ] Backup reminder / last-export date
- [ ] Offline core workflows
- [ ] Service worker update handling

## Stage 9 — Link-import enhancement (only if feasible)
- [ ] Server-side metadata importer (Open Graph, Product/Offer)
- [ ] SSRF protections, timeouts, size limits
- [ ] Honest extraction, never invent data

## Stage 10 — Accessibility, responsive polish, tests, documentation
- [ ] Keyboard navigation + visible focus
- [ ] Form labels + validation + error messages
- [ ] Empty states, loading/error/success feedback
- [ ] Delete confirmation / undo
- [ ] Reduced-motion support
- [ ] Responsive 360px to desktop
- [ ] Vitest + React Testing Library tests
- [ ] Playwright critical browser workflows
- [ ] Type check, tests, production build
- [ ] Final docs and handoff summary
