---
id: FEAT-015
type: feature
title: Hide phases on project charts
status: verified
source: you
created: 2026-12-07
round: FEAT-015-plan.html
area: charts
branch: item/FEAT-015-hide-phases-on-project-charts
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\FEAT-015
---

## What gets built
From round FEAT-015-plan:
- [x] Hidden list: TASK-007's hidden set is kept in this browser by task ID and shared by every chart; IDs no longer in the data are dropped
- [x] All projects Gantt: the eye on phase and task rows in All tasks; a hidden phase takes its tasks; Key items leaves them out too; project bars keep their real dates
- [x] All projects Timeline leaves hidden phases and their tasks out
- [x] Toolbar: "N hidden" on All projects lists each as "Project › Phase" with Show all, as on a project's chart
- [x] Exports of All projects (PNG / PowerPoint) leave them out and say "N hidden" in the legend
- [x] Browser tests: hide on All projects and see it gone on the project's chart, reload keeps it, Show all, Timeline and an export; dist rebuilt

## Summary
- On All projects › Gantt › All tasks, each task row now has the same eye as a project's chart. Hiding a phase takes it and all its tasks off the All projects Gantt (All tasks and Key items) and the All projects Timeline; the project's own bar keeps its real dates.
- There is one hidden list for every chart: hide something on All projects and it's gone from the project's chart too, and the other way round. It's kept in this browser, so it lasts after a reload (hides on a project's chart used to clear on reload). Hides of deleted tasks are dropped.
- The All projects toolbar shows "N hidden", listing each as "Project › Phase" with Show all, like a project's chart. PNG / PowerPoint exports of All projects leave hidden items out and say "N tasks hidden" in the legend.
- Scheduling, float and the critical path are untouched: hiding only changes what's drawn.

## Evidence
- `node --test browser-tests/hide-phases-portfolio.test.js` (new, added to `npm run test:browser`): 5 of 5 pass: eye in All tasks hides a phase with its tasks, project bar unchanged, Key items too, same list on the project's chart; a hide from a project's chart shows on All projects, lasts after reload, Show all lasts too; All projects Timeline (Key items and All tasks); Gantt and Timeline exports ("3 tasks hidden", hidden names absent, no eyes); stale IDs dropped from storage.
- Breakage check: with the hidden list not passed to All projects and pruning switched off, all 5 fail.
- `browser-tests/hide-tasks.test.js`: TASK-007's "hides … not the portfolio, and end on reload" test now checks the new behaviour (All projects leaves it out, it lasts after a reload); 7 of 7 pass.
- `npm test`: 344 of 344 pass (includes the static-build check; `dist/project-tracker.html` rebuilt and committed).
- `npm run test:browser`: 310 of 310 pass.
- All projects, All tasks, before and after hiding the Permits phase:
  ![before](shots/FEAT-015/082051-before.png)
  ![after](shots/FEAT-015/082051-after.png)
- Commit 229672a on item/FEAT-015-hide-phases-on-project-charts. Proposed decision D-122: the legend reads "N tasks hidden" (as on a project's chart), a part-hidden phase fits its visible tasks, and the All projects list covers projects on show.

**To check:** the legend wording ("3 tasks hidden" when one phase with two tasks is hidden, rather than "1 hidden"), see D-122; exports weren't opened in PowerPoint itself. Changes touch `charts.js`, `gantt.js` and `timeline.js` near the portfolio builders, which FEAT-012/FEAT-013 also edit, so expect small merge conflicts there.

## History
- 2026-12-07 17:10 created by you (quick-add)
- 2026-12-07 17:21 Claude suggested triage: charts, low, possible duplicate of TASK-007
- 2026-12-07 17:48 Claude ran a discovery round: FEAT-015-discover.html (does TASK-007 cover it; saved hides, bar-only hide, All projects)
- 2026-12-07 19:10 Claude read round 1 (the ask is hiding phases on All projects; phase hides take its tasks; kept in this browser: D-074 to D-076) and ran round 2: FEAT-015-discover-2.html
- 2026-12-07 17:46 Claude read round 2 (shared hides, real project dates, Gantt/Timeline/exports, kept after reload: D-087 to D-090) and ran round 3: FEAT-015-discover-3.html
- 2026-12-07 22:01 Claude read round 3 (the same eye in All tasks, one "N hidden" in the toolbar: D-099, D-100); you picked Propose the plan: FEAT-015-plan.html
- 2026-12-08 07:57 planned through round FEAT-015-plan (you approved the plan): area charts, 6 build line(s) as its checklist
- 2026-12-08 07:57 you pressed Start (queued after FEAT-012)
- 2026-12-08 08:16 Claude started it on item/FEAT-015-hide-phases-on-project-charts (worktree, from master)
- 2026-12-08 08:21 Claude finished it on item/FEAT-015-hide-phases-on-project-charts (229672a): done, waiting for your review
- 2026-12-08 17:35 you pressed Merge & done; waiting for Claude to merge
- 2026-12-08 17:41 Merged into master (b9b01f1); dist/ rebuilt from the merged sources; npm test 369/369 and npm run test:browser 350/350 on master after all merges; worktree and branch removed
