---
id: FEAT-010
type: feature
title: milestones with a date range
status: verified
branch: item/FEAT-010-ranged-milestones
source: you
created: 2026-12-04
round: FEAT-010-plan.html
effort: M
area: scheduling
---

## Summary
A milestone can now last several days. The task panel gives a milestone an optional **Ends** date; empty, it's the usual one-day milestone, exactly as before.
- **Scheduling:** a ranged milestone schedules like a task. Work after it waits for its end; when work before it slips, it moves and keeps its length; set by hand, it holds its dates and shows a conflict. Counted in working or calendar days, like a task.
- **Saving:** stored as a milestone with a length (0 = one day). Export and import keep it; older files load as one-day milestones.
- **Tasks list:** its start, end and length, like any task. Link wording treats it as a task ("starts… finishes") instead of "falls / is reached".
- **Gantt:** a diamond at each end joined by a line, labeled "Dec 7 – 9"; links attach at the right ends; dragging moves the whole range.
- **Timeline:** the label over a bracket, two diamonds joined on the band; staggering counts the range's width. Exports follow both charts.

## Evidence
- Commit 5dfee13 on item/FEAT-010-ranged-milestones.
- Logic tests: 326 pass (12 new in test/ranged-milestones.test.js; plus a ranged-milestone case in the random-plan schedule checks).
- Browser tests: 301 pass (5 new in browser-tests/ranged-milestones.test.js: Tasks list, panel Ends date and clearing it, a slip, Gantt and Timeline drawing with their exports).
- Breakage checks: turning off each rule made tests fail: Gantt drawing (1), Timeline drawing (1), the panel's Ends field (1), the Tasks list length (2), scheduling as a task (12), saving the length (7), link wording (1).
- Looked at both charts in the app: they match the plan's sketch.
- dist/project-tracker.html rebuilt.

## What gets built
From round FEAT-010-plan.html:
- [ ] Store (both storage modes): a milestone may have a length, set from an Ends date on its own day clock; empty Ends = 0 as today; checked on update; kept by export and import; logic tests
- [ ] Scheduler: a ranged milestone schedules like a task (links, moves keeping its length, set by hand holds with a conflict, float and critical path); logic tests including the random-plan checks
- [ ] Task panel: an optional Ends date when Milestone is ticked; Tasks list shows its start and end
- [ ] Gantt: two diamonds joined by a line and a "Dec 1 – 3" label; dragging moves the range; links attach at the right ends
- [ ] Timeline: label over a bracket, two diamonds joined on the band; staggering counts its width; exports follow
- [ ] Browser tests: make one, slip its predecessor, set by hand → conflict, each chart and export, a one-day milestone unchanged; breakage checks; dist rebuilt

## History
- 2026-12-04 21:37 created by you (quick-add)
- 2026-12-04 22:56 Claude suggested a triage: scheduling, medium, needs a discovery round
- 2026-12-04 23:12 Claude built discovery round 1 (FEAT-010-discover.html)
- 2026-12-04 23:25 Claude built discovery round 2 (FEAT-010-discover-2.html); corrected question 3 as D-055
- 2026-12-04 23:40 Claude built discovery round 3 (FEAT-010-discover-3.html)
- 2026-12-05 00:20 Claude drafted the plan page (FEAT-010-plan.html)
- 2026-12-04 21:56 planned through round FEAT-010-plan.html (you approved the plan): area scheduling, 6 build line(s) as its checklist
- 2026-12-04 21:59 you pressed Start
- 2026-12-05 01:00 Claude started it on item/FEAT-010-ranged-milestones
- 2026-12-05 Claude finished it on item/FEAT-010-ranged-milestones (5dfee13): 326 logic and 301 browser tests pass
- 2026-12-05 08:03 you pressed Merge & done; waiting for Claude to merge
- 2026-12-05 08:05 Merged into master on the user's Merge & done
