---
id: FEAT-014
type: feature
title: show dependencies, critical paths, and critical phase paths on all project page
status: inbox
source: you
created: 2026-12-07
round: FEAT-014-plan.html
suggest_area: charts
suggest_priority: medium
suggest_type: feature
suggest_links: FEAT-006, FEAT-008, FEAT-012
suggest_why: All projects Gantt (charts area: portfolioRows in chart/gantt.js, views/charts.js). Today that chart's arrows are only cross-project links in Key items, every link only in All tasks, and every arrow is drawn as not critical. The Critical path and Phase paths boxes show only on a project's own chart (views/charts.js:160-161, 182-187), so none of the three can be seen across projects. The engine already works out a critical path per project and per phase (FEAT-006), so this is mostly drawing what exists. One open point for discovery: one path per project, or one across all projects through cross-project links. Related to FEAT-012 and FEAT-013, filed minutes before it, as part of the same push on links in the Gantt. It isn't a duplicate: FEAT-012 is where linked rows sit (one reading was the All projects chart), and FEAT-013 is making links. Medium: it's how you see what drives the whole portfolio.
---

## History
- 2026-12-07 17:09 created by you (quick-add)
- 2026-12-07 17:18 Claude suggested triage: charts, medium
- 2026-12-07 17:44 Claude ran a discovery round: FEAT-014-discover.html (which arrows, what critical means across projects, phase paths, Key items)
- 2026-12-07 19:00 Claude read round 1 (Links toggle, both kinds of path, picked phase paths, critical tasks join Key items: D-070 to D-073) and ran round 2: FEAT-014-discover-2.html
- 2026-12-07 19:40 Claude read round 2 (path to a milestone you pick, one toolbar control, point or keep phase paths: D-084 to D-086) and ran round 3: FEAT-014-discover-3.html
- 2026-12-07 17:48 Claude read round 3 (picker both ways, any task or phase, others faded, on project charts too: D-095 to D-098) and ran round 4: FEAT-014-discover-4.html
- 2026-12-07 22:02 Claude read round 4 (search picker, own tasks plus linked rows, spare days shown: D-104 to D-106); you picked Propose the plan: FEAT-014-plan.html (a parent with 3 tasks; the third waits for BUG-017)
