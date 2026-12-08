---
id: FEAT-012
type: feature
title: linked tasks dependencies location in Gantt need to be changable (reorder tasks in gantt chart)
status: verified
source: you
created: 2026-12-07
round: FEAT-012-plan.html
area: charts
branch: item/FEAT-012-linked-tasks-dependencies-loca
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\FEAT-012
---

## What gets built
From round FEAT-012-plan:
- [x] Placement: each other-project row goes right above the first task that waits on it, or right below the first task it waits on (chart/gantt.js projectRows); logic tests
- [x] Drag: the names-column drag (reorder.js) also takes linked rows; dropping one stores "below task X" for this project in this browser, and saves nothing to the project
- [x] Kept places follow task X when your tasks are reordered; if X is deleted or hidden, the row goes back to its own place
- [x] A ↺ beside each moved linked row puts it back
- [x] Arrows follow the rows; PNG and PowerPoint exports draw the same order
- [x] Browser tests: a linked row lands by its task, drag and reload keeps it, reorder your tasks and it follows, ↺, an export; dist rebuilt

## Progress
- 2026-12-08 07:56 building in the FEAT-012 worktree: reading chart/gantt.js, reorder.js and the exports first
- 2026-12-08 08:04 built and committed on item/FEAT-012-linked-tasks-dependencies-loca (e108d89); ready for review

## Summary
- **Placement** (`public/js/chart/gantt.js`, `projectRows` + `placeLinkedRows`): each "Project › Task" row sits right above the first of your tasks that waits on it, or right below the first task it waits on; one row per linked task, next to the first of its tasks in the chart (D-077, D-078).
- **Drag** (`public/js/views/charts.js` `mountGantt`, `public/js/reorder.js`): the names-column drag now also takes linked rows. Dropping one stores "below task X" (or the very top) for this project in `localStorage` (`tracker.linkedRows`, via `ctx.linkedPlaces` / `setLinkedPlaces` in `public/js/ctx.js`); nothing is sent to the project (D-066, D-101). Your own tasks still save their order as before (D-102); pointing at a linked row while moving your own task counts as the task that row goes with.
- **Follows its task** (D-092): a kept place is "below X", so it moves with X when your tasks are reordered; if X is hidden, folded away or deleted, the row goes back to its own place (the stored place is kept and works again if X comes back).
- **↺** (D-091): drawn beside each moved linked row, in the eye button's spot; clicking it forgets that place. Never drawn in exports.
- **Arrows and exports**: arrows are drawn from the rows, so they follow; PNG/SVG and PowerPoint exports build their rows through the same `projectRows`, so they keep the order.
- My calls, as proposed decisions: D-116 (dragged rows go before the automatic ones below the same task), D-117 (dragging your own task over a linked row), D-118 (stored per project in `tracker.linkedRows`). README has a line on it.

## Evidence
- `node --test test/linked-rows.test.js`: 10 logic tests pass (placement above/below, several links → one row by the first, kept place, follows reorder, order of several kept rows, top, hidden/folded/deleted falls back, unknown places ignored, links unchanged).
- `node --test browser-tests/linked-rows.test.js`: 12 pass (6 scenarios × browser and server storage): a linked row lands by its task and its arrow follows it; drag + reload keeps it and the saved projects are byte-for-byte unchanged; reordering your tasks takes it along, hiding its task puts it back; dragging your own task over a linked row; ↺; the exported image keeps the order with no ↺. Added to `npm run test:browser`.
- Related browser files (`reorder`, `layout`, `hide-tasks`, `gantt-marks`, `static`, `linked-rows`): 100 pass. `npm test`: 354 pass (with `dist/project-tracker.html` rebuilt).
- Screenshot checked: Ops › Yankee dragged below Alpha shows the ↺ and Delta's arrow climbs to it.
- Not tested: the .pptx file opened in PowerPoint (it uses the same rows as the image export, which is tested); touch screens (the drag is mouse only, as before).

**To check:** on a project whose tasks link with another project, open its Gantt: each "Project › Task" row sits by its task. Drag one by its name under another task, reload, reorder your tasks, press its ↺, and export to PowerPoint.

## History
- 2026-12-07 17:06 created by you (quick-add)
- 2026-12-07 17:12 Claude suggested triage: charts, medium
- 2026-12-07 17:30 Claude ran a discovery round: FEAT-012-discover.html (which rows, who places them, where it counts)
- 2026-12-07 18:40 Claude read round 1 (linked rows; automatic and draggable; kept in this browser: D-064, D-065, D-066) and ran round 2: FEAT-012-discover-2.html
- 2026-12-07 19:20 Claude read round 2 (next to its task, one row, exports keep the place: D-077 to D-079) and ran round 3: FEAT-012-discover-3.html
- 2026-12-07 17:47 Claude read round 3 (a ↺ per moved row, it follows the task it was dropped under: D-091, D-092); you picked Propose the plan: FEAT-012-plan.html
- 2026-12-07 17:50 planned through round FEAT-012-plan (you approved the plan): area charts, 6 build line(s) as its checklist
- 2026-12-08 07:55 you pressed Start
- 2026-12-08 07:56 Claude started the build in worktree FEAT-012
- 2026-12-08 08:04 Claude finished the build (e108d89): done, waiting for your review
- 2026-12-08 17:35 you pressed Merge & done; waiting for Claude to merge
- 2026-12-08 17:41 Merged into master (0b32409); dist/ rebuilt from the merged sources; npm test 369/369 and npm run test:browser 350/350 on master after all merges; worktree and branch removed
