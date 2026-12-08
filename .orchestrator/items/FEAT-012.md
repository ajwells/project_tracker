---
id: FEAT-012
type: feature
title: linked tasks dependencies location in Gantt need to be changable (reorder tasks in gantt chart)
status: doing
source: you
created: 2026-12-07
round: FEAT-012-plan.html
area: charts
rank: 1
branch: item/FEAT-012-linked-tasks-dependencies-loca
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\FEAT-012
---

## What gets built
From round FEAT-012-plan:
- [ ] Placement: each other-project row goes right above the first task that waits on it, or right below the first task it waits on (chart/gantt.js projectRows); logic tests
- [ ] Drag: the names-column drag (reorder.js) also takes linked rows; dropping one stores "below task X" for this project in this browser, and saves nothing to the project
- [ ] Kept places follow task X when your tasks are reordered; if X is deleted or hidden, the row goes back to its own place
- [ ] A ↺ beside each moved linked row puts it back
- [ ] Arrows follow the rows; PNG and PowerPoint exports draw the same order
- [ ] Browser tests: a linked row lands by its task, drag and reload keeps it, reorder your tasks and it follows, ↺, an export; dist rebuilt

## Progress
- 2026-12-08 07:56 building in the FEAT-012 worktree: reading chart/gantt.js, reorder.js and the exports first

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
