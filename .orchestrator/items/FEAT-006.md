---
id: FEAT-006
type: feature
title: How to discern a critical path for two seperate sub tasks
status: verified
branch: item/FEAT-006-phase-paths
source: you
created: 2026-12-03
round: FEAT-006-plan.html
effort: L
area: scheduling
---

## Summary
- Each top-level summary (phase) now has its own critical path: the tasks with no float against **that phase's** finish, counting only links between its own tasks. The scheduler gets this from one more backward pass per phase, the same pass as the project's, so firm links and fixed tasks behave as they do today. Float, critical, At risk, the panel and the overview are unchanged.
- On a project's Gantt that chain is outlined in the phase's own color, and the links between its tasks follow. A task already on the project's path stays red. The legend gets "<phase> path" for each phase with a path of its own, and the tooltip adds "Drives <phase>'s finish".
- A **Phase paths** box beside Critical path, on by default. PNG / SVG / PowerPoint exports follow it.
- Colors come from a fixed set of four per theme, clear of red, the conflict color and link grey. A phase keeps its color by its place in the project.
- In CSP V3 nothing changes, because its only phase ends with the project.

## Evidence
- `test/phase-paths.test.js`: 9 logic tests (two phases ending apart, parallel chains, links leaving a phase, a summary link from outside, a firm link, completed tasks, tasks outside any phase). `npm test`: 293 of 293.
- `browser-tests/phase-paths.test.js`: 5 of 5 (colors, links and legend on a two-phase plan, the box off and on, Critical path off, exports with the box on and off, a one-phase plan unchanged). Added to `npm run test:browser`.
- Breakage checks: phase measured to the project's finish 5 of 9 fail; tasks from outside measured 3 of 9; completed tasks on a path 1 of 9; phase color beating red 3 of 5; exports ignoring the box 1 of 5. The link filter I first wrote did nothing (its check caught nothing), so I removed it: a phase's pass only measures its own tasks.
- `npm run test:browser`: 265 of 266; the one failure is BUG-008, the stale-date test.
  ![Two-phase example](shots/FEAT-006/214229-phases-demo.png)
  ![CSP V3, unchanged](shots/FEAT-006/214229-phases-csp.png)
- `dist/project-tracker.html` rebuilt.

**To check:** the extra box makes the Gantt toolbar wrap to two lines at 1400px on both pictures. Light-mode colors were only checked in the SVG, not by eye. Not tried in PowerPoint itself.

## What gets built
From round FEAT-006-plan.html:
- [ ] Scheduler: for each top-level summary, a backward pass to that summary's finish over its own tasks and links; each leaf gets the phase it drives (if any). Float and health untouched
- [ ] Logic tests: two phases ending at different times, parallel chains in one phase, links leaving the phase, firm links, completed tasks, a single phase ending with the project (no change)
- [ ] Gantt: a "Phase paths" box beside Critical path, on by default; phase colors on bars not already red; a legend entry per phase that has a path; tooltip line
- [ ] Exports (PNG / SVG / PowerPoint) follow the box and carry the legend entries
- [ ] Browser tests: colors and legend on a two-phase plan, the box off and on, red wins on overlap, CSP V3 unchanged
- [ ] Breakage checks for the new rules; dist rebuilt

## History
- 2026-12-03 21:18 created by you (quick-add)
- 2026-12-03 21:19 Claude suggested triage: area scheduling, priority medium
- 2026-12-03 21:27 Claude built discovery round 1 (FEAT-006-discover.html)
- 2026-12-03 21:30 Claude built discovery round 2 (FEAT-006-discover-2.html)
- 2026-12-03 21:32 Claude built discovery round 3 (FEAT-006-discover-3.html): recap only, ready for a plan
- 2026-12-03 21:48 Claude drafted the plan page (FEAT-006-plan.html)
- 2026-12-03 21:37 planned through round FEAT-006-plan.html (you approved the plan): area scheduling, 6 build line(s) as its checklist
- 2026-12-03 21:38 you pressed Start
- 2026-12-03 21:39 Claude started it on item/FEAT-006-phase-paths
- 2026-12-03 21:47 Claude finished it on item/FEAT-006-phase-paths (f1f6434): done, waiting for your review
- 2026-12-03 21:44 you pressed Merge & done; waiting for Claude to merge
- 2026-12-03 21:45 Claude merged it into master (25a55e0) and deleted its branch
