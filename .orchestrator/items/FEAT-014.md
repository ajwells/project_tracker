---
id: FEAT-014
type: feature
title: show dependencies, critical paths, and critical phase paths on all project page
status: verified
source: you
created: 2026-12-07
round: FEAT-014-plan.html
area: charts
tasks: TASK-009, TASK-010, TASK-011
---

## Tasks
From round FEAT-014-plan:
- TASK-009: Links on All projects: a Links choice on the All projects toolbar (None, Between projects, All), Detail only chooses rows; arrows drawn for the links chosen in All tasks and Key items; exports follow; kept in this browser; browser tests for each choice and an export; dist rebuilt
- TASK-010: Critical paths on All projects: the Critical path control (Off · Each project · Whole portfolio) on All projects, Each project draws every project's own path; phase paths shown for the project row you point at, its "paths" mark keeps them on, exports show the kept ones; Key items adds the path's tasks while a path is on; browser tests for each setting, pointing and keeping phase paths, Key items; dist rebuilt
- TASK-011: What drives a target (waits for BUG-017): scheduler spare days to a chosen task or phase's finish across projects, by the same steps as a phase's path, with logic tests including random plans; Whole portfolio's target picker (milestones by date, type any name) next to the control and "Show what drives this" in the panel and tooltip, kept in this browser; the path in red, "5d spare" beside tasks that could move it, faded tasks that can't, exports follow; a project's own chart gets the same through its own tasks and the linked rows on it; browser tests; dist rebuilt; start only after BUG-017 is merged

## History
- 2026-12-07 17:09 created by you (quick-add)
- 2026-12-07 17:18 Claude suggested triage: charts, medium
- 2026-12-07 17:44 Claude ran a discovery round: FEAT-014-discover.html (which arrows, what critical means across projects, phase paths, Key items)
- 2026-12-07 19:00 Claude read round 1 (Links toggle, both kinds of path, picked phase paths, critical tasks join Key items: D-070 to D-073) and ran round 2: FEAT-014-discover-2.html
- 2026-12-07 19:40 Claude read round 2 (path to a milestone you pick, one toolbar control, point or keep phase paths: D-084 to D-086) and ran round 3: FEAT-014-discover-3.html
- 2026-12-07 17:48 Claude read round 3 (picker both ways, any task or phase, others faded, on project charts too: D-095 to D-098) and ran round 4: FEAT-014-discover-4.html
- 2026-12-07 22:02 Claude read round 4 (search picker, own tasks plus linked rows, spare days shown: D-104 to D-106); you picked Propose the plan: FEAT-014-plan.html (a parent with 3 tasks; the third waits for BUG-017)
- 2026-12-08 07:56 planned through round FEAT-014-plan (you approved the plan): area charts, a parent with 3 task(s) (TASK-009, TASK-010, TASK-011)
- 2026-12-08 17:59 all its tasks verified (TASK-009, TASK-010, TASK-011)
