---
id: FEAT-013
type: feature
title: Quick link FS0 on Gantt chart
status: inbox
source: you
created: 2026-12-07
round: FEAT-013-plan.html
suggest_area: charts
suggest_priority: medium
suggest_type: feature
suggest_links: FEAT-012, BUG-015
suggest_why: A faster way to make the most common link, finish-to-start with no lag, straight on the Gantt (charts area: views/charts.js). Today a link is added only in the task panel (Depends on: pick a project, pick a task, Add; drawer.js:397-408), which already adds FS 0. So this is about skipping the panel, not a new link type. It's related to FEAT-012, filed a minute before: both are about working with links right on the Gantt. They aren't duplicates (one places linked rows, the other makes links), but one discovery round could cover both. The gesture has to share the bars with dragging to move and resize, which BUG-015 just changed for short bars. Medium: it saves time on every plan, and the panel still works.
---

## History
- 2026-12-07 17:07 created by you (quick-add)
- 2026-12-07 17:15 Claude suggested triage: charts, medium
- 2026-12-07 17:36 Claude ran a discovery round: FEAT-013-discover.html (the gesture, moves it causes, where it works)
- 2026-12-07 18:50 Claude read round 1 (dot handle, preview before Apply, everywhere incl. phases and All projects: D-067, D-068, D-069) and ran round 2: FEAT-013-discover-2.html
- 2026-12-07 19:30 Claude read round 2 (phase links, phase dots, no bad targets, a note after: D-080 to D-083) and ran round 3: FEAT-013-discover-3.html
- 2026-12-07 17:47 Claude read round 3 (dot on hover, links into other projects just made: D-093, D-094); you picked Propose the plan: FEAT-013-plan.html
