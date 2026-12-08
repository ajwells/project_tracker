---
id: TASK-010
type: task
title: Critical paths on All projects
status: verified
area: charts
part_of: FEAT-014
source: plan:FEAT-014
created: 2026-12-08
seed: plan:FEAT-014:Critical paths on All projects: the Critical path control (Off · Each project · Whole portfolio) on All projects, Each project draws every project's own path; phase paths shown for the project row you point at, its "paths" mark keeps them on, exports show the kept ones; Key items adds the path's tasks while a path is on; browser tests for each setting, pointing and keeping phase paths, Key items; dist rebuilt
branch: item/TASK-010-critical-paths-on-all-projects
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\TASK-010
---
## What it is
Critical paths on All projects: the Critical path control (Off · Each project · Whole portfolio) on All projects, Each project draws every project's own path; phase paths shown for the project row you point at, its "paths" mark keeps them on, exports show the kept ones; Key items adds the path's tasks while a path is on; browser tests for each setting, pointing and keeping phase paths, Key items; dist rebuilt

## Why
Part of FEAT-014 (show dependencies, critical paths, and critical phase paths on all project page).

## Progress
- 2026-12-08 08:25 building in worktree project_tracker-worktrees/TASK-010 on item/TASK-010-critical-paths-on-all-projects (from TASK-009's branch, so TASK-009 merges first)
- 2026-12-08 08:32 built and committed (7754dca); ready for review

## History
- 2026-12-08 07:56 made from FEAT-014's plan (round FEAT-014-plan), which you approved
- 2026-12-08 07:57 you pressed Start (queued after FEAT-012)
- 2026-12-08 08:25 started building (worktree, on top of TASK-009)
- 2026-12-08 08:33 built (7754dca on item/TASK-010-critical-paths-on-all-projects, on top of TASK-009), ready for review
- 2026-12-08 17:35 you pressed Merge & done; waiting for Claude to merge
## Summary
- **Critical path: Off · Each project · Whole portfolio** sits beside Links on All projects' Gantt (`public/js/views/charts.js`, `pathChoice`). It starts on Off (proposed D-124) and is kept in this browser (`ctx.portfolioPath`, D-110).
- **Each project** outlines every project's own critical path in red, with its arrows inside the project drawn in red even under Links: Between projects (None still draws none, proposed D-125), and adds the path's tasks to Key items (D-073). The legend gains "Critical path".
- **Phase paths**: pointing at a project's name row outlines its phase paths in their colours (screen-only overlay, `data-paths`); a small **paths** mark on the row (only on projects that have a phase path) keeps them on, adds those tasks to Key items, and names them in the legend as "project · phase path". Kept projects last until reload (proposed D-126).
- **Exports** draw the critical path and the kept phase paths, never the pointed-only ones or the mark (D-111).
- **Whole portfolio** is in the control but can't be picked ("coming soon" tooltip): its content is TASK-011, which waits for BUG-017. Uses the scheduler's existing critical / drivesPhase values; BUG-017's float issue is untouched.
- Changed: `public/js/chart/gantt.js` (portfolioRows, layoutGantt, pathsMark), `public/js/chart/core.js` (data-paths), `public/js/ctx.js`, `public/js/views/charts.js`, `public/styles.css`; new `browser-tests/portfolio-paths.test.js` (in `npm run test:browser`); dist rebuilt.

## Evidence
- `node --test browser-tests/portfolio-paths.test.js`: 8/8 pass (Off default and Whole portfolio disabled; Each project red + Key items + arrows; Links None; kept across reload; pointing shows/hides phase paths, task rows don't; paths mark keeps/releases them and adds them to Key items; exports with path and kept phase paths, without pointed ones or the mark; a project's own Gantt unchanged).
- Related browser files (portfolio-paths, portfolio-links, phase-paths, gantt-marks, hidden-projects, milestone-labels, hide-tasks, conflicts, layout, static, date-window, ranged-milestones, phone): 131/131 pass.
- `npm test`: 344/344 pass, including static-build after `npm run build:static`.
- Screenshot checked by eye (dark mode): control, red path and the paths mark sit cleanly in the toolbar and label column.

**To check:** built on TASK-009's branch (Links choice), so **TASK-009 must merge first**. On All projects › Gantt: pick Critical path › Each project and see each project's critical tasks appear in Key items with red outlines and arrows; point at a project's name row (switch to All tasks to see most rows) for its phase paths, click its "paths" mark to keep them, then Copy for PowerPoint to see the kept ones in the export. Note pointing in Key items only colours rows already listed (D-126). Proposed decisions D-124, D-125, D-126 await your OK.
- 2026-12-08 17:41 Merged into master (d5484f3); dist/ rebuilt from the merged sources; npm test 369/369 and npm run test:browser 350/350 on master after all merges; worktree and branch removed
