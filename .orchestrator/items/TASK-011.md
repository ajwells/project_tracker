---
id: TASK-011
type: task
title: What drives a target (waits for BUG-017)
status: verified
area: charts
part_of: FEAT-014
suggest_links: BUG-017
source: plan:FEAT-014
created: 2026-12-08
seed: plan:FEAT-014:What drives a target (waits for BUG-017): scheduler spare days to a chosen task or phase's finish across projects, by the same steps as a phase's path, with logic tests including random plans; Whole portfolio's target picker (milestones by date, type any name) next to the control and "Show what drives this" in the panel and tooltip, kept in this browser; the path in red, "5d spare" beside tasks that could move it, faded tasks that can't, exports follow; a project's own chart gets the same through its own tasks and the linked rows on it; browser tests; dist rebuilt; start only after BUG-017 is merged
branch: item/TASK-011-what-drives-a-target-waits-for
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\TASK-011
---
## What it is
What drives a target (waits for BUG-017): scheduler spare days to a chosen task or phase's finish across projects, by the same steps as a phase's path, with logic tests including random plans; Whole portfolio's target picker (milestones by date, type any name) next to the control and "Show what drives this" in the panel and tooltip, kept in this browser; the path in red, "5d spare" beside tasks that could move it, faded tasks that can't, exports follow; a project's own chart gets the same through its own tasks and the linked rows on it; browser tests; dist rebuilt; start only after BUG-017 is merged

## Why
Part of FEAT-014 (show dependencies, critical paths, and critical phase paths on all project page).

## History
- 2026-12-08 07:56 made from FEAT-014's plan (round FEAT-014-plan), which you approved
- 2026-12-08 07:56 Claude linked BUG-017: this draws the same float, so start it only after BUG-017 is merged
- 2026-12-08 07:56 Claude moved its BUG-017 link to a suggestion (links are yours to set)
- 2026-12-08 07:57 you pressed Start (queued after FEAT-012)
- 2026-12-08 17:42 Claude started building it in its worktree
- 2026-12-08 17:59 you pressed Merge & done; waiting for Claude to merge
## Progress
- 2026-12-08 17:42 Started: reading the plan, decisions and session log; then the scheduler's spare days to a target, the Whole portfolio picker, the drawing, a project's own chart, tests and dist.
- 2026-12-08 17:58 Built in 3 commits on item/TASK-011-what-drives-a-target-waits-for; logic 385 and browser 357 pass.

## Summary
- **Scheduler** (`public/shared/scheduler.js`): `computeSchedule` takes a `target` (any task or phase) and, for a project's chart, `within`; it returns each feeding task's spare days to the target's finish by the same steps as a phase's path, across projects. Tasks whose slip can't reach it are left out (faded) (D-131, proposed).
- **All projects:** Whole portfolio can now be picked; a box beside it lists milestones by date, then every phase and task, and takes any typed name. The path is red ("Drives X" in the legend), tasks that could move it later show "Nd spare", the rest are faded. The target and its path join Key items (D-130). Kept in this browser (D-110).
- **Show what drives this** in the panel (Stop showing on the target), and shift-click on a task's bar or name, which its tooltip mentions (D-128, proposed). On a project's pages it uses that project's chart; elsewhere it opens Whole portfolio.
- **A project's own chart:** a What drives box, through its own tasks and the linked rows on it (D-105); while picked, the target's path replaces the critical and phase paths. On a phone the box shows once a target is picked (D-129, proposed).
- **Exports** draw the same red, spare labels and faded tasks, with legend entries.
- **Known gap:** BUG-017's case 2 (firm leads) is still open, so spare days can be off in plans with firm leads (negative SS/SF links). The new brute-force tests use the standard definition, as `critical-path.test.js` does.

## Evidence
- `npm test`: 385 pass, 0 fail (new `test/drives.test.js`: 9 worked examples, plus brute force over 870 random plans with two targets each, including phased plans: slipping each task by its spare days leaves the target and its feeding links as they were, one day more changes them, and tasks listed as unable to move it don't after 250 days).
- Breakage checks: treating every feeding task as limited failed 3 logic tests; starting the pass from the target's finish instead of far off failed 6; turning off fading failed 3 of 7 browser scenarios.
- `npm run test:browser`: 357 pass, 0 fail, including the new `browser-tests/portfolio-drives.test.js` (7 scenarios: picker order and unknown names, pick by typing, a phase as target kept across reload and cleared with ×, the panel button and shift-click, export, server storage, a project's chart). The first full run failed the phone test "upright, the Gantt chart scrolls inside its frame" because the new box made the toolbar taller; fixed by showing it on phones only once a target is picked, then the full run passed.
- `dist/project-tracker.html` rebuilt (891 KB, 27 modules); `static-build` test passes.
- Screenshots (light All projects, dark project chart) checked: red path with dashed red cross-project arrows, "17d spare" / "15d spare", faded unrelated and late rows.

**To check:** on All projects' Gantt pick Critical path → Whole portfolio and type a milestone's name in the box beside it; switch Detail to All tasks to see "Nd spare" and faded rows; open a task's panel and press Show what drives this; on a project's Gantt try the What drives box; Copy for PowerPoint shows the same. Plans with firm leads may show spare days that are off (BUG-017 case 2).
- 2026-12-08 18:00 Merged into master (247f9e6); npm test 385/385 and npm run test:browser 357/357 on master; worktree and branch removed
