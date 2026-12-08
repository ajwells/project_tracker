---
id: FEAT-013
type: feature
title: Quick link FS0 on Gantt chart
status: planned
source: you
created: 2026-12-07
round: FEAT-013-plan.html
area: charts
rank: 2
queued: after FEAT-012
---

## What gets built
From round FEAT-013-plan:
- [ ] Dot: shown just past the right end of the bar or phase you point at, on a project's Gantt, its other-project rows, and All projects
- [ ] Drag: a line follows the mouse; only tasks that can take the link light up (not itself, not already linked from it, no loop), using the same check as the panel
- [ ] Drop: adds an FS 0 link on the task or phase dropped on (as drawer.js does); if tasks would move, the bar-drag preview with Apply / Cancel
- [ ] Note: "Linked: B after A (FS 0) · Edit", naming the other project when there is one; Edit opens the panel at its links
- [ ] Both storage modes save the link as the panel does; logic tests for the valid-target check
- [ ] Browser tests: link two tasks, onto and from a phase, a bad drop, a drop that moves tasks then Apply and Cancel, a link into another project on All projects; dist rebuilt

## History
- 2026-12-07 17:07 created by you (quick-add)
- 2026-12-07 17:15 Claude suggested triage: charts, medium
- 2026-12-07 17:36 Claude ran a discovery round: FEAT-013-discover.html (the gesture, moves it causes, where it works)
- 2026-12-07 18:50 Claude read round 1 (dot handle, preview before Apply, everywhere incl. phases and All projects: D-067, D-068, D-069) and ran round 2: FEAT-013-discover-2.html
- 2026-12-07 19:30 Claude read round 2 (phase links, phase dots, no bad targets, a note after: D-080 to D-083) and ran round 3: FEAT-013-discover-3.html
- 2026-12-07 17:47 Claude read round 3 (dot on hover, links into other projects just made: D-093, D-094); you picked Propose the plan: FEAT-013-plan.html
- 2026-12-07 22:01 planned through round FEAT-013-plan (you approved the plan): area charts, 6 build line(s) as its checklist
- 2026-12-08 07:55 you pressed Start
