---
id: FEAT-012
type: feature
title: linked tasks dependencies location in Gantt need to be changable (reorder tasks in gantt chart)
status: inbox
source: you
created: 2026-12-07
round: FEAT-012-plan.html
suggest_area: charts
suggest_priority: medium
suggest_type: feature
suggest_links: FEAT-008
suggest_why: Gantt rows and their order (charts area: chart/gantt.js, views/charts.js, reorder.js). The likeliest reading: a project's Gantt lists the tasks from other projects that it links to as extra "Project › Task" rows, and those always sit at the end and can't be dragged. Reordering (2026-11-23) works only on the project's own tasks, and not on All projects. So a linked task can end up far from the task it feeds, with long arrows to follow. It could instead mean reordering on the All projects chart (FEAT-008's view), so a discovery round should settle which. Medium: it's about readability, and nothing is wrong in the data. It isn't a rewording of FEAT-011 (merge queue), so no dup.
---

## History
- 2026-12-07 17:06 created by you (quick-add)
- 2026-12-07 17:12 Claude suggested triage: charts, medium
- 2026-12-07 17:30 Claude ran a discovery round: FEAT-012-discover.html (which rows, who places them, where it counts)
- 2026-12-07 18:40 Claude read round 1 (linked rows; automatic and draggable; kept in this browser: D-064, D-065, D-066) and ran round 2: FEAT-012-discover-2.html
- 2026-12-07 19:20 Claude read round 2 (next to its task, one row, exports keep the place: D-077 to D-079) and ran round 3: FEAT-012-discover-3.html
- 2026-12-07 20:12 Claude read round 3 (a ↺ per moved row, it follows the task it was dropped under: D-091, D-092); you picked Propose the plan: FEAT-012-plan.html
