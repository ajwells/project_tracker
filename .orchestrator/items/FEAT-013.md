---
id: FEAT-013
type: feature
title: Quick link FS0 on Gantt chart
status: verified
source: you
created: 2026-12-07
round: FEAT-013-plan.html
area: charts
branch: item/FEAT-013-quick-link-fs0-on-gantt-chart
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\FEAT-013
---

## What gets built
From round FEAT-013-plan:
- [x] Dot: shown just past the right end of the bar or phase you point at, on a project's Gantt, its other-project rows, and All projects
- [x] Drag: a line follows the mouse; only tasks that can take the link light up (not itself, not already linked from it, no loop), using the same check as the panel
- [x] Drop: adds an FS 0 link on the task or phase dropped on (as drawer.js does); if tasks would move, the bar-drag preview with Apply / Cancel
- [x] Note: "Linked: B after A (FS 0) · Edit", naming the other project when there is one; Edit opens the panel at its links
- [x] Both storage modes save the link as the panel does; logic tests for the valid-target check
- [x] Browser tests: link two tasks, onto and from a phase, a bad drop, a drop that moves tasks then Apply and Cancel, a link into another project on All projects; dist rebuilt

## Progress
- 2026-12-08 08:05 building in worktree FEAT-013 on top of FEAT-012 (e108d89): reading the Gantt code first
- 2026-12-08 08:15 built and committed on item/FEAT-013-quick-link-fs0-on-gantt-chart (5b6e409, dd53aef), on top of FEAT-012; ready for review

## Summary
- **Built on FEAT-012** (branch starts at e108d89, not merged yet): **FEAT-012 must merge first**, then this one.
- **Dot** (`public/js/quick-link.js`, `mountQuickLink`, called from `mountGantt` in `public/js/views/charts.js`): pointing at a bar, milestone or phase shows a small dot just past its right end, only on that bar (D-067, D-093, D-081); on a project's Gantt, its other projects' rows and All projects (not on a project's rollup row). It sits past the bar's end, so a bar's resize edge (and BUG-015's short-bar rule) is untouched. `layoutGantt` now also returns where each bar is (`bars`).
- **Drag**: a dashed line follows the mouse; only tasks that can take the link light up, and the one under the mouse gets a ring (D-082). Esc cancels; the release's click is swallowed without a timer. The check is `linkTargets` in the new `public/shared/link-check.js`: not itself, not one already waiting on it (as the panel's list), no loop over the scheduler's graph (summaries pass links to their subtasks), which is what saving refuses.
- **Drop**: adds FS 0 on the task or phase dropped on (D-080, D-108), saved through the panel's link queue, now in `public/js/link-edits.js` (moved out of `drawer.js`, same behaviour), so both storage modes save it as the panel does. If tasks would move, it's held like a dragged bar (`proposeLink` in `public/js/held-edit.js`): the panel opens on that task with the card ("The link after "Drawings" moves 2 tasks") and outlines on the chart, and Apply / Cancel (D-068). A held link is rebuilt from the task's links as they are if the plan changes meanwhile.
- **Note** (`linkedNote`): "Linked: Review after Drawings (FS 0) · Edit", naming a task's project when it isn't the chart's ("Yard in Ops"); on All projects both when they differ (D-094). Edit opens the panel scrolled to Depends on (D-083). README has a line on it.
- My calls, as proposed decisions: D-119 (the dropped-on task moving counts, so it waits for Apply), D-120 (drop anywhere in a lit task's row), D-121 (how the note names projects; 8 s).

## Evidence
- `node --test test/link-check.test.js`: 6 logic tests pass: itself and already-linked left out, loops through other projects, onto and from a phase, unknown tasks, FS 0; and **every pair of tasks in 150 random plans with phases inside phases agrees with what `StoreCore.updateTask` accepts** (over 3,000 pairs). Breakage checks: ignoring summaries' inherited links failed it (seed 3), and ignoring subtask→summary edges failed 2 tests.
- `node --test browser-tests/quick-link.test.js` (new, added to `npm run test:browser`): 14 pass (7 scenarios × browser and server storage): the dot shows only past the bar pointed at, clear of its right end, also on a phase and another project's row; linking two tasks saves FS 0, shows the note, no panel, and Edit opens the panel at its links; onto a phase and from a phase; a bad drop (itself, a loop, one already linked don't light up; Esc; nothing saved, no panel); a drop that moves tasks shows the card and outlines, Cancel saves nothing, Apply saves and shows the note; from and onto another project's row on a project's Gantt; a link into another project on All projects, with both projects named and no dot on project rows. Breakage check: lighting every task and skipping the hold failed the bad-drop and Apply/Cancel scenarios in both modes.
- `npm test`: 360 pass (dist/project-tracker.html rebuilt and committed). `npm run test:browser`: 331 pass.
- Screenshots checked (dark theme): the dot past Drawings; mid-drag with Follow lit, Permits (already linked) not lit and Review ringed; the note after the drop.
- Not tested: touch (mouse only, D-107), a drag that needs the chart to scroll (no auto-scroll while dragging a link), light theme.

**To check:** FEAT-012 merges first. On a project's Gantt, point at a bar and drag its dot onto a later task: only valid tasks light up, the arrow appears and the note says "Linked: … (FS 0) · Edit"; try Edit. Drag onto a task that follows links (it moves): the panel waits for Apply; try Cancel and Apply. Try a phase, another project's row, and All projects.

## History
- 2026-12-07 17:07 created by you (quick-add)
- 2026-12-07 17:15 Claude suggested triage: charts, medium
- 2026-12-07 17:36 Claude ran a discovery round: FEAT-013-discover.html (the gesture, moves it causes, where it works)
- 2026-12-07 18:50 Claude read round 1 (dot handle, preview before Apply, everywhere incl. phases and All projects: D-067, D-068, D-069) and ran round 2: FEAT-013-discover-2.html
- 2026-12-07 19:30 Claude read round 2 (phase links, phase dots, no bad targets, a note after: D-080 to D-083) and ran round 3: FEAT-013-discover-3.html
- 2026-12-07 17:47 Claude read round 3 (dot on hover, links into other projects just made: D-093, D-094); you picked Propose the plan: FEAT-013-plan.html
- 2026-12-07 22:01 planned through round FEAT-013-plan (you approved the plan): area charts, 6 build line(s) as its checklist
- 2026-12-08 07:55 you pressed Start
- 2026-12-08 08:05 Claude started the build (branch item/FEAT-013-quick-link-fs0-on-gantt-chart, on FEAT-012)
- 2026-12-08 08:15 Claude built it on FEAT-012 (5b6e409, dd53aef): done, ready for review; proposed D-119 to D-121
- 2026-12-08 17:35 you pressed Merge & done; waiting for Claude to merge
- 2026-12-08 17:41 Merged into master (5a5a14a); dist/ rebuilt from the merged sources; npm test 369/369 and npm run test:browser 350/350 on master after all merges; worktree and branch removed
