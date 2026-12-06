---
id: FEAT-007
type: feature
title: timeline sub tasks should be organized based on tasks
status: verified
source: you
created: 2026-12-04
round: FEAT-007-plan.html
effort: M
area: charts
branch: item/FEAT-007-timeline-sub-tasks-should-be-o
---

## Summary
- The Timeline now groups the bars below the band by phase (top-level summary), in the project's task-list order, not by date. Everything under a phase stays in its group.
- Key items: each group starts with the phase's own bar on a row of its own; its tasks are packed by date in shared rows beneath it, as before. A faint line separates groups.
- All tasks: no summary bars there, so a small grey phase name starts each group instead.
- Tasks under no phase (e.g. a top-level task marked Show on timeline) share one group at the end, labeled "Other". When a project has no phases at all, it's drawn exactly as before, with no "Other" label and no lines.
- All projects Timeline: each project in turn, then its phases in task-list order inside it.
- A group with nothing in view (all hidden, or outside the From / To window) is left out together with its line. If a phase's own bar is outside the window but some of its tasks are in it, the group keeps its small name instead of the bar.
- Unchanged: milestones above the band, the date window, hides, colors, cut labels. PNG / SVG / PowerPoint exports call the same layout, so they follow (SVG export checked by a test).
- `dist/project-tracker.html` was not rebuilt on this branch (parallel branches would conflict on it); rebuild it once after merging with `npm run build:static`.

## Evidence
- `npm test`: 300 / 300 pass (was 293; 7 new in `test/timeline-groups.test.js`: phase on each item, task-list order, phase bar first, Other last, no-phase project unchanged, hidden / date window leave a group out, All projects order).
- `npm run test:browser` (BROWSER_TEST_CONCURRENCY=4): 277 tests, 274 pass, 0 fail, 3 cancelled. The 3 cancelled are `browser-tests/static.test.js`: `scripts/build-static.js` can't find `index.html`'s pptxgen line because this worktree checked files out with CRLF endings (`public/index.html` is unchanged from master); unrelated to this change, should pass in the main repo.
- New file `browser-tests/timeline-groups.test.js`: 7 / 7 pass (two-phase plan on Key items and All tasks, CSP V3-like one-phase plan with a loose task, All projects grouping, a hidden phase, a date window, the export SVG). Added to `test:browser` before static.test.js.
- Breakage checks (each rule broken on purpose, then the file restored exactly; logic fail / browser fail out of 7 each):
  - groups in date order instead of task-list order: 5 / 4 fail
  - packing across groups (phases ignored, as before): 5 / 7 fail
  - phase bar packed with its tasks, not on its own row: 1 / 2 fail
  - Other placed first: 5 / 6 fail
  - Other dropped: 5 / 6 fail
  - empty groups kept: 2 / 1 fail
  - no line between groups: 3 / 5 fail

![Key items: Design then Build in task-list order, each phase bar first, a faint line between, loose tasks in Other at the end](shots/FEAT-007/212400-key-items.png)

![All tasks: a small phase name starts each group instead of its bar](shots/FEAT-007/212401-all-tasks.png)

**To check:** a PowerPoint export by eye (the lines and names are plain shapes / text, not tested in PowerPoint), and the dist rebuild after merge.

## What gets built
From round FEAT-007-plan.html:
- [ ] Timeline groups: items carry their phase; projectGroups and the All projects groups split each project into phase groups in task-list order, plus "Other" at the end
- [ ] Layout: lanes packed per group (phase bar first), a faint line between groups, and a small phase name on All tasks
- [ ] Empty groups left out (hidden tasks, the From / To window); milestones unchanged
- [ ] Exports (PNG / SVG / PowerPoint) follow; logic tests for grouping and order
- [ ] Browser tests: CSP V3 and a two-phase plan on Key items and All tasks, the All projects Timeline, loose tasks in Other, with a hide and a date window; dist rebuilt

## History
- 2026-12-04 21:04 created by you (quick-add)
- 2026-12-04 21:06 Claude suggested triage: area charts, priority medium
- 2026-12-04 21:10 Claude built discovery round 1 (FEAT-007-discover.html)
- 2026-12-04 21:16 Claude built discovery round 2 (FEAT-007-discover-2.html)
- 2026-12-04 21:24 Claude drafted the plan page (FEAT-007-plan.html)
- 2026-12-04 21:13 planned through round FEAT-007-plan.html (you approved the plan): area charts, 5 build line(s) as its checklist
- 2026-12-04 21:14 you pressed Start (in parallel with BUG-010)
- 2026-12-04 21:30 Claude started it in parallel with BUG-010, in its own worktree
- 2026-12-04 21:24 Claude finished it on item/FEAT-007-timeline-sub-tasks-should-be-o (285da18): done, waiting for your review
- 2026-12-04 21:24 you pressed Merge & done; waiting for Claude to merge
- 2026-12-04 21:58 Claude merged it into master (2b0d623), rebuilt dist, removed its worktree and branch
