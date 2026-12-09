---
id: FEAT-017
type: feature
title: Hide tasks and phases from Key items, and hide whole projects from the All projects chart
status: verified
source: you
created: 2026-12-08
round: FEAT-017-plan.html
area: charts
branch: item/FEAT-017-hide-tasks-and-phases-from-key
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\FEAT-017
---

You, in Ask Claude (2026-12-08 18:02, asked to make it an item): "they should be hidable from the key items page too, and whole projects should be able to be hidden as well"

## Summary
- **Key items has the eye** on All projects: every task row (milestones, linked tasks, Timeline tasks, critical-path and "what drives" path tasks) can be hidden right there, on the same hidden list as every chart (D-137, D-138; replaces D-099). It shows on hover, as on a project's chart.
- **"phases ▾" on each project's row** (Key items and All tasks): a small list with a box per phase, ticked while it shows. Unticking hides the phase and all its tasks everywhere (D-076, D-087), kept in this browser; the project's own bar keeps its real dates (D-088). The list stays open while you tick and closes on a click elsewhere or Esc. "phases" turns bold while any phase is hidden; on a phone it's just "▾". Projects with no phases have no list.
- **An eye on each project's row** sets the saved "Hide from All projects" flag from Settings (D-135), so the project leaves the cards, Gantt, Timeline and Links, moves to the sidebar's Hidden group, and "Show N hidden projects" appears. With that ticked, the hidden project's eye is struck through, and clicking it shows the project again (proposed D-142).
- **Exports from Key items** leave hidden rows out and say "N tasks hidden" (D-122); the eyes and the phases list are never exported. This already followed from FEAT-015; it's now tested from Key items.
- Scheduling is untouched: hides change only what's drawn. Code: `public/js/chart/gantt.js` (project-row eye, phases mark, `hideable` in Key items), `public/js/views/charts.js` (clicks, the phases list, the PATCH for the project flag), `public/styles.css`.

## Evidence
- Commit `7f84633` on `item/FEAT-017-hide-tasks-and-phases-from-key`.
- New `browser-tests/hide-key-items.test.js` (added to `npm run test:browser`), **8 of 8 pass**, server and this-browser storage for the first three: eye on every Key items row incl. a path task, hiding a milestone removes it from the project's chart, lasts after a reload, Show all; the phases list hides a phase and its tasks on Key items, All tasks and the project's chart, project bar unchanged, kept after a reload, re-ticking brings it back; the project eye saves `hidden: true`, the project leaves the chart and cards, sits in the sidebar's Hidden group, its Settings box is ticked, "Show 1 hidden project" brings it back with the struck eye, which unhides it; an export from Key items says "4 tasks hidden" with no hidden names, eyes or phases list; on a 390px phone the list is "▾" and fits the screen.
- `browser-tests/hide-phases-portfolio.test.js`: its "Key items has no eye (D-099)" check now checks the opposite (D-138); 5 of 5 pass.
- Breakage checks: Key items eye switched off → 3 of 8 fail; project eye not saved → 2 of 8 fail. Files restored afterwards.
- `npm test`: **385 of 385** pass (dist rebuilt and committed; static-build check passes). `npm run test:browser`: **365 of 365** pass, no flakes, including the phone layout test.

![Key items with the eyes and the project row's paths · phases ▾ · eye](shots/FEAT-017/key-items.png)
![The phases list on CSP V3 with Permits unticked](shots/FEAT-017/phases-menu.png)

**To check:** the project eye and struck-through eye to unhide (proposed D-142); whether bold "phases" is enough of a sign that a phase is hidden; the project name gets less room on narrow screens now that its row has paths, phases and an eye; the toast after hiding a project.

## What gets built
From round FEAT-017-plan:
- [x] Key items: the eye on every task row (milestones, linked tasks, Timeline tasks, path tasks), using the same hidden list as every chart
- [x] Project row on the All projects Gantt (Key items and All tasks): a "phases ▾" list to hide or show each phase, and an eye that hides the project
- [x] The project eye sets the saved "Hide from All projects" flag from FEAT-008, so it leaves the cards, Gantt, Timeline and Links tabs; "Show N hidden projects" brings it back
- [x] Exports from Key items leave hidden rows out and say "N tasks hidden" (D-122)
- [x] Browser tests in both storage modes: hide a milestone and a phase from Key items and see them gone on the project's chart, reload keeps them, hide a project from the chart and see it in Settings and "Show N hidden projects", Show all; dist rebuilt

## Progress
- 18:09 Claude started building in the worktree (item/FEAT-017-hide-tasks-and-phases-from-key): reading the chart code first
- 18:15 built, tested and committed (7f84633)

## History
- 2026-12-08 18:02 created by Claude from your Ask Claude message (17:53), at your request; the Make it an item button didn't make one
- 2026-12-08 18:02 triaged: suggested charts, medium
- 2026-12-08 18:04 Claude proposed a plan (FEAT-017-plan.html): one piece in charts, 3 open decisions with Claude's pick
- 2026-12-08 18:07 planned through round FEAT-017-plan (you approved the plan): area charts, 5 build line(s) as its checklist
- 2026-12-08 18:07 D-138 replaces D-099 (Key items gets the eye), from the approved plan page
- 2026-12-08 18:08 you pressed Start
- 2026-12-08 18:09 Claude started it on item/FEAT-017-hide-tasks-and-phases-from-key (worktree, from master)
- 2026-12-08 18:15 Claude finished it on item/FEAT-017-hide-tasks-and-phases-from-key (7f84633): done, waiting for your review; proposed D-142
- 2026-12-08 18:50 you pressed Merge & done; waiting for Claude to merge
- 2026-12-08 18:51 Merged into master (d4dda56); npm test 385/385 and npm run test:browser 365/365 on master; worktree and branch removed
