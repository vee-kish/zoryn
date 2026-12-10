# Progress

## Current implementation order
1. App shell, schema, Dexie model, and theme foundation
2. Today planner, task scheduling, accomplishments, and reflection flow
3. Goal, milestone, and task-link progress tracking
4. Habit definitions, logs, and truthful analytics
5. Capture inbox, image handling, and shared board membership
6. Shopping items, budgets, and currency-safe totals
7. Notes and review insights
8. Backup/restore, offline PWA shell, and export/import validation
9. Accessibility polish, mobile responsiveness, and final verification

## Active fix
- Normalized local calendar date handling so dates stay in the user’s local timezone instead of UTC.
- Replaced date key generation in planner, habit summaries, and review ranges with the shared local-date helper.
- Kept the working app flow intact while tightening date correctness for task planning and habit analytics.
