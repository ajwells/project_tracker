---
id: TASK-007
type: task
title: Hide tasks on the Gantt
status: verified
branch: item/TASK-007-hide-tasks
area: charts
part_of: FEAT-005
source: plan:FEAT-005
created: 2026-12-03
seed: plan:FEAT-005:Hide tasks on the Gantt: eye button on each row of a project's Gantt names column (shown on hover), hides kept with collapse and cleared on reload; "N hidden · Show all" in the toolbar lists hidden tasks to show one or all; chart dates fit the bars still showing, and a summary reaching past an edge is cut with a mark, real dates in its tooltip; arrows and lead/lag labels into or out of hidden tasks dropped, conflict badges stay; same hides on the Timeline page and in PNG / SVG / PowerPoint exports, with a "N tasks hidden" legend line; browser tests for hide, Show all, the range shrinking (CSP V3 shape), Timeline and exports, logic tests unchanged
---
## What it is
Hide chosen tasks on a project's Gantt so the chart's dates fit what's left (D-022, D-023, D-024, D-025, D-028, D-029, D-031).
- [ ] Eye button on each row of the Gantt names column (shown on hover); hides kept beside collapse in `ctx`, cleared on reload
- [ ] "N hidden · Show all" in the toolbar lists hidden tasks to show one or all
- [ ] Chart dates fit the bars still showing (`layoutGantt`, `gantt.js:24`); a summary reaching past an edge is cut with a mark, real dates in its tooltip
- [ ] Arrows and lead/lag labels into or out of hidden tasks dropped; conflict badges stay
- [ ] Same hides on the Timeline page and in PNG / SVG / PowerPoint exports, with a "N tasks hidden" legend line
- [ ] Browser tests: hide, Show all, the range shrinking (CSP V3 shape), Timeline, exports; logic tests unchanged (view only)

## Summary
- On a project's Gantt, pointing at the names column shows an eye beside each task; clicking it hides that task (and anything under it) until you reload. The toolbar then shows "N hidden": pick a task to show it again, or Show all.
- The chart's dates now fit what's still showing. A summary with hidden tasks counts only its visible ones, so on CSP V3 hiding Raytheon Flight Orders moves the chart's start from about Nov 23 to about Dec 4; Phase 1 keeps its real dates and is cut at the left edge with a ‹ tab.
- Arrows and lead/lag labels to a hidden task are dropped. Scheduling, float and conflicts are untouched: hiding only changes the view.
- The same hides apply on the project's Timeline and in PNG / SVG / PowerPoint exports, which add an "N tasks hidden" legend line. The portfolio Gantt shows everything, with no eyes.

## Evidence
- `node --test browser-tests/hide-tasks.test.js`: 7 of 7 pass (nothing hidden = no change; hide; Show one / Show all; hiding a summary; exports; Timeline, portfolio and reload; Timeline cut mark). Added to `npm run test:browser`.
- Breakage checks: with the range ignoring hidden tasks 2 of 7 fail, with hides ignored on the Gantt 4 of 7, on the Timeline 2 of 7.
- `npm test`: 284 of 284 pass (the scheduler is unchanged).
- `npm run test:browser`: 254 of 255 pass. The one failure ("a task later than a firm link allows … is at risk") fails on master too and is filed as BUG-008.
- CSP V3 from `debug/project-tracker-export-2026-11-23.json`, before and after hiding Raytheon Flight Orders:
  ![before](shots/TASK-007/192130-csp-before.png)
  ![eyes on hover](shots/TASK-007/192130-csp-hover.png)
  ![after](shots/TASK-007/192131-csp-after.png)
- `dist/project-tracker.html` rebuilt from this branch; the static-build test passed with it.

**To check:** the eye only appears with a mouse pointing at the names column (on touch screens it shows faintly all the time); exports weren't opened in PowerPoint itself. Also found while testing: BUG-009, a cross-project dialog test that failed once in a full run and passed 5 of 5 alone.

## Why
Part of FEAT-005 (Subtasks under a main task are hidable but don't decrease the calendar. I want to be able to fully hide a subtask so another one can clearly be seen in a gantt chart).

## History
- 2026-12-03 19:11 made from FEAT-005's plan (round FEAT-005-plan), which you approved
- 2026-12-03 19:13 Claude wrote What it is as the plan page's checklist
- 2026-12-03 19:12 you pressed Start
- 2026-12-03 19:14 Claude started it on item/TASK-007-hide-tasks (from master)
- 2026-12-03 19:25 Claude finished it on item/TASK-007-hide-tasks (f30da66): done, waiting for your review
- 2026-12-03 21:12 you pressed Merge & done (with TASK-008, which builds on it); waiting for Claude to merge
- 2026-12-03 21:14 Claude merged it into master (8e46f0a) and deleted its branch
