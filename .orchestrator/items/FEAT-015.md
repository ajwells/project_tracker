---
id: FEAT-015
type: feature
title: Hide phases on project charts
status: inbox
source: you
created: 2026-12-07
round: FEAT-015-plan.html
suggest_area: charts
suggest_priority: low
suggest_type: feature
suggest_links: TASK-007, FEAT-005
suggest_dup: TASK-007
suggest_why: Hiding on a project's charts (charts area: gantt.js, views/charts.js). TASK-007 (verified) may already do this. Every row of a project's Gantt, phases included, has the eye in the names column (gantt.js:694, hideable). Hiding a phase takes it and all its tasks off the project's Gantt, Timeline and exports, and the dates fit what's left. So the real ask is likely one of the things TASK-007 left out: hides that last past a reload (today they're kept only until the page reloads, ctx.js:36), hiding the phase's own bar while keeping its tasks, or hiding on All projects (which shows everything). Low, since the eye already covers the basic case. Not related to FEAT-012/013/014, which are about links; this is about what's shown.
---

## History
- 2026-12-07 17:10 created by you (quick-add)
- 2026-12-07 17:21 Claude suggested triage: charts, low, possible duplicate of TASK-007
- 2026-12-07 17:48 Claude ran a discovery round: FEAT-015-discover.html (does TASK-007 cover it; saved hides, bar-only hide, All projects)
- 2026-12-07 19:10 Claude read round 1 (the ask is hiding phases on All projects; phase hides take its tasks; kept in this browser: D-074 to D-076) and ran round 2: FEAT-015-discover-2.html
- 2026-12-07 17:46 Claude read round 2 (shared hides, real project dates, Gantt/Timeline/exports, kept after reload: D-087 to D-090) and ran round 3: FEAT-015-discover-3.html
- 2026-12-07 22:01 Claude read round 3 (the same eye in All tasks, one "N hidden" in the toolbar: D-099, D-100); you picked Propose the plan: FEAT-015-plan.html
