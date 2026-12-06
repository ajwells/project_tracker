---
id: FEAT-009
type: feature
title: project/task indication for milestones in all project view
status: verified
branch: item/FEAT-009-milestone-project-labels
source: you
created: 2026-12-04
round: FEAT-009-plan.html
effort: S
area: charts
---

## Summary
- On the **All projects Timeline**, each milestone has a small line between its name and date saying its **project and phase**, in the project's color, for example "CSP V3 · Phase 1". The two "Gate review" milestones in the screenshot can now be told apart. A milestone under no phase shows just its project. Labels stand a little further apart to make room, and still don't overlap.
- On the **All projects Gantt**, the same text follows each milestone's date, right of its diamond.
- A **"Project labels"** box on both toolbars turns it off. It's on by default, and it's one setting shared by both charts that lasts until reload. Exports (PNG, SVG, PowerPoint) follow it.
- **A project's own Timeline and Gantt are unchanged**, and have no box.
- **How the branch is built:** it was stacked on FEAT-008 with master merged in. FEAT-008 is now merged, so this is FEAT-009's work only. The Timeline and Gantt use one shared helper for the text (`whereIn` in `public/js/chart/gantt.js`).

## Evidence
- New `browser-tests/milestone-labels.test.js`, **6 of 6**:
  - Two projects' same-named milestones told apart, in different colors.
  - A milestone under no phase.
  - The order name → project/phase → date, with no overlaps.
  - The Gantt text after the date.
  - The box turning it off and on for both charts.
  - Exports following the box.
  - A project's own charts unchanged.
- `npm test`: 313 of 313. `npm run test:browser`: **295 of 295**. `dist/project-tracker.html` rebuilt.
- **Breakage checks**, each run against the new file:
  - No line drawn on the Timeline: 3 fail.
  - No room left for it: 1 fails (overlap).
  - No text on the Gantt: 3 fail.
  - Project without phase: 5 fail.
  - Box ignored: 2 fail.
  - Exports ignoring the box: 1 fails.
  - Turning it on for a project's own charts: 0 fail. That change has no effect, since only All projects milestones carry the text, so there's nothing to catch.

![All projects Timeline: two "Gate review" milestones told apart](shots/FEAT-009/214232-tl.png)
![All projects Gantt: project and phase after each milestone's date](shots/FEAT-009/214232-gantt.png)

**To check:**
- PowerPoint export by eye.
- With long project or phase names, the Timeline cuts the line at about 200 px, and the Gantt cuts it at the chart's right edge.
- The screenshots show a stray "null" in the sidebar. That's BUG-011, from FEAT-008, and not part of this.

## What gets built
From round FEAT-009-plan.html:
- [ ] Timeline: milestone items on the All projects Timeline carry "<project> · <phase>"; labels get a second line in the project's color; staggering accounts for the taller label
- [ ] Gantt: milestone date labels on the All projects Gantt gain the same text
- [ ] A "Project labels" box on both toolbars, on by default, until reload; exports follow it
- [ ] Browser tests: two projects' same-named milestones told apart, no-phase milestones, the box off and on, exports; a project's own Timeline unchanged; dist rebuilt

## History
- 2026-12-04 21:07 created by you (quick-add)
- 2026-12-04 21:14 Claude suggested triage: area charts, priority medium
- 2026-12-04 21:26 Claude built discovery round 1 (FEAT-009-discover.html)
- 2026-12-04 21:26 Claude built discovery round 2 (FEAT-009-discover-2.html): the off switch
- 2026-12-04 21:36 Claude drafted the plan page (FEAT-009-plan.html)
- 2026-12-04 21:18 planned through round FEAT-009-plan.html (you approved the plan): area charts, 4 build line(s) as its checklist
- 2026-12-04 21:19 you pressed Start (queued after BUG-010, FEAT-007, FEAT-008)
- 2026-12-04 22:20 Claude started it on item/FEAT-009-milestone-project-labels, stacked on FEAT-008
- 2026-12-04 23:10 Claude finished it on item/FEAT-009-milestone-project-labels (1ba347c): done, waiting for your review
- 2026-12-04 21:43 you pressed Merge & done; waiting for Claude to merge
- 2026-12-04 23:16 Claude merged it into master (0fa7d25) and deleted its branch
