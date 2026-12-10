# Zoryn — Product Specification

**Zoryn** is a personal, phone-first progressive web application. It connects goals and milestones, flexible daily and weekly planning, habit building and reduction, a record of unplanned accomplishments, vision boards and inspiration, prioritized shopping and lightweight purchase budgeting, and notes/reflection/progress reviews.

The user likes paper notebooks and needs flexibility. The application should feel calm, personal, and forgiving — not like a corporate dashboard or a rigid productivity scoring system.

## Core principles
- An aspiration does not need a deadline.
- A task does not need a goal.
- A habit does not need a goal.
- A saved image does not need a price.
- An unfinished plan does not mean an unproductive day.
- AI inside the finished application is OUT OF SCOPE. No chatbot UI, model integrations, API keys, or fake AI functionality.
- Native/hybrid mobile packaging is OUT OF SCOPE.

## Design direction (botanical journal)
- Warm ivory background `#FAF7F2`, soft white surface `#FFFDFA`, forest green primary `#355747`, pale sage `#DCE6D8`, dusty pink accent `#EBCDD2`, cocoa brown text `#4B3832`.
- Restrained serif headings, readable sans-serif body.
- Rounded cards, subtle borders, generous spacing, large touch targets.
- Mobile-first navigation: Today / Planner / Capture / Vision / More.
- Goals, Habits, Shopping, Review, Notes, Settings easy to find; not every module in bottom nav.
- Respect reduced-motion. Subtle transitions only.
- Occasional small leaf/botanical line-art in empty states and dividers.
## Data model (typed entities)
- Life areas
- Goals (title, description, life area, optional start/deadline, priority, status: not started/active/paused/completed/archived, milestones, linked tasks, notes/attachments)
- Milestones
- Tasks
- Habit definitions + dated logs (build/reduce direction, schedule daily/weekdays/X per week, tracking method yes/no/count/duration/max limit, paused/active/archived)
- Accomplishment entries
- Notes/reflections
- Capture items (may belong to multiple boards; optional shopping details or goal link)
- Boards + board memberships
- Shopping details
- Budgets + budget memberships
- Attachments (image blobs)

Relationships use references, not duplication. A capture item may appear in Vision and Shopping without duplicating shopping info.

Deletion behavior is explicit: deleting a board does not silently delete shared items or their shopping information.


## Features

### Quick capture / Inbox
- Prominent Add/Capture action for Link, Image, Text idea/note, Task, Shopping item, Already-completed accomplishment.
- Minimal entries save immediately into Inbox; organization later.
- Source URL, image upload, or meaningful text each sufficient to create a capture item.
- No requirement to fill title, board, price, deadline, and category together.

### Goals
- Title, description, customizable life area.
- Optional start date and deadline.
- Priority.
- Status: not started, active, paused, completed, archived.
- Milestones, linked tasks, optional linked habits and inspiration.
- Notes and attachments.
- Flexible yearly/quarterly/monthly/weekly/daily planning horizons; none required.
- Long-term aspirations without dates supported.
- Progress calculation explicit: task-based goals use completed linked actionable tasks. Manual/numeric progress clearly labeled. Habit check-ins never auto-equate to goal completion. No misleading percentages when no measurement exists.

### Flexible planner
- Inbox / unscheduled tasks.
- Selected planning day.
- Optional start time and duration.
- Optional deadline distinct from scheduled work time.
- Today list and weekly view.
- Priority, category, notes, optional goal/milestone links.
- Time blocking optional; unscheduled and timed tasks coexist.
- Unfinished tasks: reschedule, return to inbox, mark no longer needed/cancelled, leave unchanged.
- Never silently mark unfinished work completed. Never auto-move every unfinished task to tomorrow.
- Simple controls usable without drag-and-drop.

### Done log / Also accomplished
- Today screen distinguishes planned tasks, completed planned tasks, additional unplanned accomplishments.
- "Log something I did": description, date (default today), optional duration/category/notes/goal link, saved directly as completed.
- Complete an existing task instead of duplicating.
- Summary: "2 of 4 planned tasks completed; 3 additional accomplishments."
- Honest planned completion metric with additional work shown separately.
- Optional reflection: "What changed today?"


### Habits
- Build or reduce/break direction; name; optional life area/goal link.
- Schedule: daily, selected weekdays, or X times per week.
- Optional start/end dates.
- Tracking method + target.
- Paused/active/archived state.
- Tracking methods: Yes/no, Count, Duration, Maximum limit, Occurrence logging (for reduction).
- Success semantics explicit per method. For reduction habits, zero recorded occurrences does not automatically mean success unless user confirms the day or records a check-in.
- States: Successful, Unsuccessful, Unrecorded, Intentionally skipped, Not scheduled, Paused.
- Analytics: completed vs due check-ins, weekly/monthly consistency, recorded totals/trends, reduction frequency, optional streaks.
- Document denominator and skip rules. Do not count future days as missed. Do not erase history after one missed day.
- If a task completes a linked habit, offer explicit action to update both, preventing duplicate habit logs.

### Vision boards
- Vision space -> boards -> items. Item can be on more than one board. Nested folders optional (not v1).
- Items: optional title/notes, images, source link, tags, optional estimated price/currency + recorded date, optional goal and shopping connections.
- Image-only or text-only aspiration valid. No mandatory deadline or price.
- "Create goal from this item" retains original board item and links to goal.

### Shopping and lightweight budgeting
- Shopping details: name, category, quantity, priority (essential/important/nice to have/someday), needed-by date, status (considering/planned/purchased/cancelled), seller/source, optional unit price + currency, price recorded date, optional shipping/other charges, local/international/unknown purchase type, delivery availability (unknown/checking/confirmed), optional actual amount paid + purchase date.
- Priority user-controlled. Never infer category is always essential/optional.
- Quantity � unit price; shipping/other charges at correct level. Estimate vs actual distinct. Unknown prices are not zero.
- Budgets: named budget, amount, currency, optional period; explicitly selected shopping items; planned known total; unknown-price item count; actual spend; remaining budget with basis stated.
- No adding values in different currencies. Manual exchange rate for KES estimate with date; otherwise separate currency totals. No live FX service.
- NOT a full accounting/banking/debt/investment app.

### Link importing
- Paste URL; validate http/https. Save original link even if extraction fails. Editable preview. User can add image, title, price, notes manually.
- Optional server-side metadata importer (Open Graph, Product/Offer). Honest about ambiguous ranges/multiple offers. Never invent price/currency/title/shipping. No continuous price tracking claims. Extraction on explicit add/refresh only. Never block save on extraction failure.
- If no backend, ship manual fallback and label auto-extraction unavailable. Do not simulate successful extraction.
- If endpoint implemented: HTTP/HTTPS only, validate destinations/redirects, block loopback/private/link-local/internal targets, handle DNS/redirect SSRF, timeouts, size limits, redirect limits, content-type checks, sanitize content, no bypassing logins/anti-bot, secrets server-side.
- Instagram/Pinterest: always allow saving source links, manual image-upload fallback, no universal image download promise, distinguish remote previews from stored images.
- Share target: PWA share-target where feasible, progressive enhancement, keep paste-link and upload alternatives.
- Do not let advanced importing delay core application.

### Notes, review, analytics
- Simple dated notes/reflections with optional links to goals, tasks, captured ideas.
- Review views: goal progress with calculation basis, planned task completion, additional accomplishments separately, habit consistency with missing-data treatment, shopping estimates and actual spend, optional weekly reflection.
- No single opaque productivity score. Only recorded user data. No AI recommendations.

### Backup, privacy, offline
- Export all user data including image attachments (portable ZIP: JSON + images).
- Import with schema validation + confirmation preview. Documented replace/restore semantics. No silent duplicates.
- Backup reminder / visible last-export date. User-triggered deletion with confirmation.
- Core workflows usable offline. Show when network-only features unavailable.
- No indiscriminate third-party caching. No external analytics/trackers. No logging of notes/shopping.
- Real PWA manifest icons, app name "Zoryn". Installable config, offline app shell. Handle service-worker updates without discarding work.
- No guaranteed closed-app reminders. If omitted, document clearly. No nonfunctional reminder switches.

## Acceptance criteria (minimum)
- Data survives reload.
- Task created, scheduled, completed, rescheduled.
- Unplanned accomplishment appears separately from planned work.
- Goal links to milestones/tasks without forced planning levels.
- Habit supports build/reduce direction and appropriate check-ins.
- Missing habit data not silently successful or failed.
- Image-only vision item saved.
- One item in Vision and Shopping without duplication.
- Unknown prices reported, not counted as free.
- Mixed currencies not summed without explicit conversion.
- Failed link import still permits saving original link.
- Backup export/restore preserve relationships and images.
- Core features offline after initial load.
- Main screens usable at small phone widths.
- No dead primary controls or fake integration success states.

Tests for: dates/planning-day handling; habit schedule/target calculations; shopping totals and currency rules; accomplishment counts and dedup; backup validation and round-trip restoration.

