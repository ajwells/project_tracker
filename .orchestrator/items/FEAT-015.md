---
id: FEAT-015
type: feature
title: Hide phases on project charts
status: planned
source: you
created: 2026-12-07
round: FEAT-015-plan.html
area: charts
rank: 6
queued: after FEAT-012
---

## What gets built
From round FEAT-015-plan:
- [ ] Hidden list: TASK-007's hidden set is kept in this browser by task ID and shared by every chart; IDs no longer in the data are dropped
- [ ] All projects Gantt: the eye on phase and task rows in All tasks; a hidden phase takes its tasks; Key items leaves them out too; project bars keep their real dates
- [ ] All projects Timeline leaves hidden phases and their tasks out
- [ ] Toolbar: "N hidden" on All projects lists each as "Project › Phase" with Show all, as on a project's chart
- [ ] Exports of All projects (PNG / PowerPoint) leave them out and say "N hidden" in the legend
- [ ] Browser tests: hide on All projects and see it gone on the project's chart, reload keeps it, Show all, Timeline and an export; dist rebuilt

## History
- 2026-12-07 17:10 created by you (quick-add)
- 2026-12-07 17:21 Claude suggested triage: charts, low, possible duplicate of TASK-007
- 2026-12-07 17:48 Claude ran a discovery round: FEAT-015-discover.html (does TASK-007 cover it; saved hides, bar-only hide, All projects)
- 2026-12-07 19:10 Claude read round 1 (the ask is hiding phases on All projects; phase hides take its tasks; kept in this browser: D-074 to D-076) and ran round 2: FEAT-015-discover-2.html
- 2026-12-07 17:46 Claude read round 2 (shared hides, real project dates, Gantt/Timeline/exports, kept after reload: D-087 to D-090) and ran round 3: FEAT-015-discover-3.html
- 2026-12-07 22:01 Claude read round 3 (the same eye in All tasks, one "N hidden" in the toolbar: D-099, D-100); you picked Propose the plan: FEAT-015-plan.html
- 2026-12-08 07:57 planned through round FEAT-015-plan (you approved the plan): area charts, 6 build line(s) as its checklist
- 2026-12-08 07:57 you pressed Start (queued after FEAT-012)
