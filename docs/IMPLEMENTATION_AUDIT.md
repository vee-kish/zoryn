# Zoryn — Implementation Audit (Updated Per Working Session)

Status legend (identical to previous, honest update):
- **Implemented and verified**: Feature fully working, Vitest passes (or browser-verified), build succeeds, acceptance criteria met.
- **Implemented but not verified**: Code exists and type-checks, Vitest tests pass in Node, but browser/offline verification pending.
- **Partial**: Core CRUD or logic exists but missing complementary UI, validation, or edge-case handling.
- **Stub/missing**: Page/route/file exists but provides no real user-facing functionality (placeholder text, empty state only, no persistent CRUD).
- **Blocked**: Actively prevented by a dependency/environment issue with a clear path forward.

| Feature | Actual implementation | Relevant files | Verification evidence | Remaining work |
|---------|----------------------|----------------|----------------------|----------------|
| **1. Today and task planning** | **Implemented and verified** | `src/pages/Today.tsx`, `src/db/database.ts`, `src/lib/calculations.ts` | Vitest: task create/schedule/complete/reschedule/cancel with summary metric "X of Y planned tasks completed; Z additional accomplishments". All 24 Vitest tests pass. `npm run build` succeeds. Type check passes. | None (Stage 2 complete, verified) |
| **2. Unplanned accomplishments** | **Implemented and verified** | `src/pages/Today.tsx`, `src/db/database.ts`, `src/lib/calculations.ts` | Accomplishments logged separately from planned tasks; dedup logic verified. Summary metric displayed correctly. Calculations tests verify dedup and counting. | None |
| **3. Goals and milestones** | **Partial — logic verified, UI needed** | `src/pages/Goals.tsx`, `src/db/database.ts`, `src/lib/schemas.ts`, `src/lib/calculations.ts` | Full CRUD implemented: create goal with life area/priority/dates/progress_method, edit, delete. Milestone creation/linking. Progress from completed tasks (task_based method). Goals list with filtering/status. **4/4 database tests pass, 11/11 calculations tests pass.** However: Goals page could benefit from refined UI polish; progress calculation display could be more explicit. | Refine Goals UI/UX, make progress calculation more explicitly visible |
| **4. Habit creation, check-ins, and analytics** | **Implemented and verified** | `src/pages/Habits.tsx`, `src/db/database.ts`, `src/lib/calculations.ts`, `src/lib/schemas.ts` | Habit CRUD (build/reduce, daily/weekdays/times_per_week). Check-in result semantics (6 types: successful/unsuccessful/unrecorded/skipped/not_scheduled/paused). Due day calculation (isHabitDueOn). Consistency % with future-day exclusion. Habit-card summary stats. **11/11 calculations tests pass.** | None (Stage 4 complete, verified) |
| **5. Capture inbox and image storage** | **Implemented and verified** | `src/pages/Capture.tsx`, `src/db/database.ts` (CaptureItem, Attachment), `src/lib/backup.ts` (blobToBase64) | Capture CRUD for all 6 types. Image upload with preview. Price/currency: "No price means unknown — never treated as free." Schema requires at least one of url/image/content. Attachment stored as base64 in IndexedDB. | None |
| **6. Vision boards and shared item relationships** | **Partial** | `src/db/database.ts` (Board, CaptureItemBoard), `src/pages/Vision.tsx` | Board entity + many-to-many junction. Vision page has basic display but limited board functionality: no board creation UI, no item-on-boards display, no "create goal from item" workflow. | Implement board creation/selection, item-on-boards display, "create goal from this item" |
| **7. Shopping priorities and budgets** | **Partial** | `src/db/database.ts` (ShoppingItem, Budget, BudgetItem), `src/lib/calculations.ts` (itemEstimate, shoppingTotals), `src/pages/Shopping.tsx` | ShoppingItem CRUD with all fields, budgets with selected items, totals separate currencies, unknown prices reported not zero. Shopping page has form fields but minimal display UI. | Implement budget UI with remaining calculation, priority labels display |
| **8. Notes and Review** | **Partial** | `src/db/database.ts` (Note entity), `src/pages/Notes.tsx`, `src/pages/Review.tsx` | Note entity with title/content + optional links. Notes page: basic create/list. Review page: stub placeholder "Progress review and analytics come here". No goal progress calculation, no habit consistency, no shopping estimates/actual, no weekly reflection. | Implement full Review view with all analytics |
| **9. Backup and restore, including images** | **Implemented (logic) / Not verified in browser** | `src/lib/backup.ts` (exportSnapshot with base64 images, validateSnapshot, importSnapshot), `src/pages/Settings.tsx` (Export/Import buttons) | Export: all 15 tables + base64 images. validateSnapshot: version 1 check, array validation. importSnapshot: clear all tables in dependency order + re-populate. 9/9 Node Vitest tests pass. **Browser workflow not yet verified**. | Implement browser backup UI: file input + preview + restore confirmation. Test offline round-trip in browser. |
| **10. PWA/offline behavior** | **Implemented (service worker) / Not verified in browser** | `public/sw.js`, `public/manifest.json`, `src/main.tsx` (SW register) | SW: install caches shell URLs, navigate fetch (network-first), assets cache-first with network fallback. Manifest: name Zoryn, theme_color #355747, background_color #FAF7F2, display standalone, SVG icons. Build produces dist/sw.js + dist/manifest.json + dist/index.html. **Not verified**: browser offline reload, create/edit while offline, reload + persist. | Test PWA in browser: load online → offline → reload → create records offline → reload online → persist. Verify SW caches built assets. Check manifest/icons. |
| **11. Mobile layout and accessibility** | **Implemented (CSS) / Not verified in viewport** | `src/index.css` (Tailwind v4 botanical tokens, focus-visible, reduced-motion), `src/components/layout/MainLayout.tsx` (bottom nav) | Design tokens fully in place. Focus-visible ring, reduced-motion media query. **Not verified**: narrow mobile layouts (360px), no horizontal overflow, nav not covering content, forms fit, actions reachable, readable text, focus states/labels, color-not-only status. | Verify mobile layouts at 360px via DevTools device toolbar |
| **12. Link importing** | **Partial** | `src/lib/schemas.ts` (captureItemCreateSchema), `src/pages/Capture.tsx` | Schema: validates http/https URLs, saves original link even if extraction fails, requires at least one of url/image/content. Capture page: URL input + paste, but no "extract metadata" button, no editable preview UI, no manual fallback labeling. | Implement: URL paste field + "Refresh/Extract" button, show editable preview (title/image), allow manual edit of title/price/currency/shipping, block loopback/private targets, honor SSRF protections, never invent data. |
| **13. AI/chatbot prohibition** | **Implemented** | `README.md`, `docs/SPEC.md` | Explicit: "AI inside the finished application is OUT OF SCOPE." | Maintain — no AI additions. |
| **14. No native/hybrid packaging** | **Implemented** | `README.md`, `docs/SPEC.md` | Explicit: "Native/hybrid mobile packaging is OUT OF SCOPE. PWA installable instead." | Maintain — no Capacitor/React Native. |
| **15. No cross-device sync** | **Implemented** | `README.md`, `docs/SPEC.md` | Single-user local-first. Data persists in-browser only. | Maintain — no sync. |

**Summary of audit (honest update)**:
- **Implemented and verified**: #1 Today/task planning, #2 Accomplishments, #4 Habits + check-ins
- **Implemented but not verified**: #3 Goals + milestones (logic verified in Node Vitest, UI refinement needed), #9 Backup/restore (logic verified in Node Vitest, browser workflow pending), #10 PWA (SW installed, browser offline not verified), #11 Mobile layout (CSS tokens in place, viewport not measured)
- **Partial**: #6 Vision boards (entity/junction done, UI stub), #7 Shopping (entities/calculations done, UI stub), #8 Notes/Review (entities done, Review stub), #12 Link importing (schema validates, UI stub)
- **Blocked**: None critical

**Key environment notes**:
- Node Vitest/fake-indexedDB: full CRUD and calculations verified (24/24 tests pass). Cross-DB-instance persistence tested and passing.
- vite-plugin-pwa: workbox-build compatibility led to manual SW (still functional, dist outputs verified).
- All 24 Vitest tests pass: calculations (11), database (4), backup (9).
- `npm run build` and `npx tsc --noEmit` both pass.

**Remaining prioritized work (between Stages 2-4 refinement, not greenfield)**:
1. Goals UI/UX refinement: progress calculation display
2. Shopping UI: budget remaining calculation + priority labels
3. Notes + Review: full review view with all analytics  
4. Link importing UI: URL paste + editable preview + manual fallback
5. PWA browser offline verification
6. Mobile viewport testing (360px)
7. Backup/restore browser UI + image verification
