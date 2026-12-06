---
id: FEAT-005
type: feature
title: Subtasks under a main task are hidable but don't decrease the calendar. I want to be able to fully hide a subtask so another one can clearly be seen in a gantt chart
status: verified
source: you
created: 2026-12-03
round: FEAT-005-plan.html
effort: M
area: charts
tasks: TASK-007, TASK-008
---

## Tasks
From round FEAT-005-plan:
- TASK-007: Hide tasks on the Gantt: eye button on each row of a project's Gantt names column (shown on hover), hides kept with collapse and cleared on reload; "N hidden · Show all" in the toolbar lists hidden tasks to show one or all; chart dates fit the bars still showing, and a summary reaching past an edge is cut with a mark, real dates in its tooltip; arrows and lead/lag labels into or out of hidden tasks dropped, conflict badges stay; same hides on the Timeline page and in PNG / SVG / PowerPoint exports, with a "N tasks hidden" legend line; browser tests for hide, Show all, the range shrinking (CSP V3 shape), Timeline and exports, logic tests unchanged
- TASK-008: Date window: From / To on the Gantt: From and To fields on a project's Gantt toolbar, Auto when empty, setting the chart's dates exactly at any zoom; bars crossing an edge are cut with the same mark, and a task wholly outside keeps an empty row with an edge arrow; lasts until reload, follows into the Timeline and exports, and the legend line names the dates; browser tests for the exact range at Fit and Week, Auto, rows outside the window and exports

## History
- 2026-12-03 18:56 created by you (quick-add)
- 2026-12-03 18:58 Claude suggested triage: area charts, priority medium
- 2026-12-03 19:05 Claude built discovery round 1 (FEAT-005-discover.html)
- 2026-12-03 19:04 Claude built discovery round 2 (FEAT-005-discover-2.html)
- 2026-12-03 19:08 Claude built discovery round 3 (FEAT-005-discover-3.html); TASK-006 drafted from round 2
- 2026-12-03 19:12 Claude built the plan page (FEAT-005-plan.html)
- 2026-12-03 19:11 planned through round FEAT-005-plan (you approved the plan): area charts, a parent with 2 task(s) (TASK-007, TASK-008)
- 2026-12-03 21:12 all its tasks verified (TASK-007, TASK-008)
