---
id: TASK-008
type: task
title: Date window
status: verified
branch: item/TASK-008-date-window
base: item/TASK-007-hide-tasks
area: charts
part_of: FEAT-005
source: plan:FEAT-005
created: 2026-12-03
seed: plan:FEAT-005:Date window: From / To on the Gantt: From and To fields on a project's Gantt toolbar, Auto when empty, setting the chart's dates exactly at any zoom; bars crossing an edge are cut with the same mark, and a task wholly outside keeps an empty row with an edge arrow; lasts until reload, follows into the Timeline and exports, and the legend line names the dates; browser tests for the exact range at Fit and Week, Auto, rows outside the window and exports
---
## What it is
A From / To date window on a project's Gantt (D-026, D-027, D-030, D-031). Builds on TASK-007's edge marks.
- [ ] From and To fields on the Gantt toolbar, Auto when empty; they set the chart's dates exactly at any zoom
- [ ] Bars crossing an edge are cut with the same mark; a task wholly outside keeps an empty row with an edge arrow (TASK-006 checks this choice afterwards)
- [ ] Lasts until reload; follows into the Timeline and exports, and the legend line names the dates
- [ ] Browser tests: exact range at Fit and Week, Auto, rows outside the window, exports

## Summary
- A project's Gantt and Timeline now have From and To date boxes. With a date in either, that end of the chart sits exactly on it, at any zoom; an empty box stays Auto, and the Auto button clears both. Typed dates apply on Enter, Tab or leaving the box; picked dates at once.
- A bar crossing an edge is cut with the same ‹ / › tab as TASK-007's hidden tasks. A row wholly outside the window keeps its place, empty, with a tab at the edge it's past (D-027; TASK-006 checks that choice). On the Timeline, which has no rows, items wholly outside are left off.
- The window lasts until reload and is shared by the project's Gantt and Timeline. Exports use it, and the legend names the dates, beside any hidden tasks ("1 task hidden · Dec 10 – Jan 15, 2027").
- From after To is refused with a message, and the window stays as it was.

## Evidence
- `node --test browser-tests/date-window.test.js`: 6 of 6 pass (exact dates at Fit and Week with rows outside and cut bars, From only, the export legend, From after To refused, the Timeline and reload). Added to `npm run test:browser`. `hide-tasks.test.js` still 7 of 7.
- Breakage checks: with the Gantt ignoring the window 5 of 6 fail, with exports ignoring it 1 of 6, with the Timeline ignoring it 1 of 6.
- `npm test`: 284 of 284 pass. `npm run test:browser`: 260 of 261; the one failure is BUG-008, which fails on master too.
- CSP V3 with Raytheon Flight Orders hidden and Dec 11 – Jan 29 picked, as in the plan's sketch:
  ![Gantt with the window](shots/TASK-008/192718-csp-window.png)
  ![Timeline with the window](shots/TASK-008/192718-csp-window-timeline.png)
- `dist/project-tracker.html` rebuilt from this branch; the static-build test passed with it.

**To check:** builds on TASK-007, which isn't merged yet: Merge & done here merges TASK-007 first. With the date boxes and "N hidden" the Gantt toolbar wraps to two lines at about 1400px wide (see the first picture). Not tried on phones or in PowerPoint itself.

## Why
Part of FEAT-005 (Subtasks under a main task are hidable but don't decrease the calendar. I want to be able to fully hide a subtask so another one can clearly be seen in a gantt chart).

## History
- 2026-12-03 19:11 made from FEAT-005's plan (round FEAT-005-plan), which you approved
- 2026-12-03 19:13 Claude wrote What it is as the plan page's checklist
- 2026-12-03 19:12 you pressed Start (queued after TASK-007)
- 2026-12-03 19:26 Claude started it on item/TASK-008-date-window, stacked on TASK-007 (not merged yet)
- 2026-12-03 19:31 Claude finished it on item/TASK-008-date-window (826be9a), stacked on TASK-007: done, waiting for your review
- 2026-12-03 21:12 you pressed Merge & done; waiting for Claude to merge
- 2026-12-03 21:14 Claude merged it into master (cb233a5) and deleted its branch
