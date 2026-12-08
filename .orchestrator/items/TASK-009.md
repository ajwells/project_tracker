---
id: TASK-009
type: task
title: Links on All projects
status: verified
area: charts
part_of: FEAT-014
source: plan:FEAT-014
created: 2026-12-08
seed: plan:FEAT-014:Links on All projects: a Links choice on the All projects toolbar (None, Between projects, All), Detail only chooses rows; arrows drawn for the links chosen in All tasks and Key items; exports follow; kept in this browser; browser tests for each choice and an export; dist rebuilt
branch: item/TASK-009-links-on-all-projects
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\TASK-009
---
## What it is
Links on All projects: a Links choice on the All projects toolbar (None, Between projects, All), Detail only chooses rows; arrows drawn for the links chosen in All tasks and Key items; exports follow; kept in this browser; browser tests for each choice and an export; dist rebuilt

## Why
Part of FEAT-014 (show dependencies, critical paths, and critical phase paths on all project page).

## History
- 2026-12-08 07:56 made from FEAT-014's plan (round FEAT-014-plan), which you approved
- 2026-12-08 07:57 you pressed Start (queued after FEAT-012)
- 2026-12-08 08:21 build started in its worktree (branch item/TASK-009-links-on-all-projects)
- 2026-12-08 08:24 built on its branch (commit ec210e3), ready for review
- 2026-12-08 17:35 you pressed Merge & done; waiting for Claude to merge
## Progress
- 2026-12-08 08:21 started: reading the All projects chart code to add the Links choice
- 2026-12-08 08:24 done: Links choice built, tests pass, dist rebuilt; proposed D-123 (starts on Between projects)

## Summary
- All projects' Gantt toolbar has a **Links** choice: None · Between projects · All. Detail (Key items / All tasks) now only picks the rows.
- Arrows are drawn for the links chosen, in Key items and All tasks; a link is drawn when both its tasks are on show. The "Cross-project link" legend entry goes when no such arrow is drawn.
- Kept in this browser (localStorage `tracker.portfolioLinks`, D-110); PNG/PowerPoint exports draw the same arrows (D-111).
- Starts on Between projects, which is how Key items looked before (proposed decision D-123). A project's own Gantt is unchanged and has no Links choice.
- Files: public/js/chart/gantt.js (portfolioRows takes `links`), public/js/ctx.js (kept choice), public/js/views/charts.js (toolbar), browser-tests/portfolio-links.test.js (new, in `npm run test:browser`), dist rebuilt.

## Evidence
- `node --test browser-tests/portfolio-links.test.js`: 6/6 pass (default Between projects in both Details; All in Key items and All tasks; None with legend; kept after reload; export under each choice; a project's own Gantt).
- Related browser tests (layout, phone, hidden-projects, milestone-labels, gantt-marks, conflicts, static, portfolio-links): 100/100 pass.
- `npm test` (includes static-build): 344/344 pass after `npm run build:static`.
- Screenshots at 1400px and phone width: the choice sits after Detail as "Links [None | Between projects | All]"; on wide screens the toolbar now wraps "Copy for PowerPoint" to a second line.

**To check:** open All projects › Gantt, switch Links between None, Between projects and All with Key items and with All tasks, reload to see it kept, and copy for PowerPoint to see the arrows follow.
- 2026-12-08 17:41 Merged into master (753998c); dist/ rebuilt from the merged sources; npm test 369/369 and npm run test:browser 350/350 on master after all merges; worktree and branch removed
