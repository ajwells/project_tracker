---
id: FEAT-017
type: feature
title: Hide tasks and phases from Key items, and hide whole projects from the All projects chart
status: planned
source: you
created: 2026-12-08
round: FEAT-017-plan.html
area: charts
rank: 1
---

You, in Ask Claude (2026-12-08 18:02, asked to make it an item): "they should be hidable from the key items page too, and whole projects should be able to be hidden as well"

## What gets built
From round FEAT-017-plan:
- [ ] Key items: the eye on every task row (milestones, linked tasks, Timeline tasks, path tasks), using the same hidden list as every chart
- [ ] Project row on the All projects Gantt (Key items and All tasks): a "phases ▾" list to hide or show each phase, and an eye that hides the project
- [ ] The project eye sets the saved "Hide from All projects" flag from FEAT-008, so it leaves the cards, Gantt, Timeline and Links tabs; "Show N hidden projects" brings it back
- [ ] Exports from Key items leave hidden rows out and say "N tasks hidden" (D-122)
- [ ] Browser tests in both storage modes: hide a milestone and a phase from Key items and see them gone on the project's chart, reload keeps them, hide a project from the chart and see it in Settings and "Show N hidden projects", Show all; dist rebuilt

## History
- 2026-12-08 18:02 created by Claude from your Ask Claude message (17:53), at your request; the Make it an item button didn't make one
- 2026-12-08 18:02 triaged: suggested charts, medium
- 2026-12-08 18:04 Claude proposed a plan (FEAT-017-plan.html): one piece in charts, 3 open decisions with Claude's pick
- 2026-12-08 18:07 planned through round FEAT-017-plan (you approved the plan): area charts, 5 build line(s) as its checklist
- 2026-12-08 18:07 D-138 replaces D-099 (Key items gets the eye), from the approved plan page
