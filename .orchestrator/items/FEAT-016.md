---
id: FEAT-016
type: feature
title: undo button, undoing the last action
status: inbox
source: you
created: 2026-12-08
round: FEAT-016-plan.html
suggest_area: interface
suggest_priority: medium
suggest_why: Every edit saves straight away: in the task panel, on the Gantt (drags, resizes, FEAT-012 moves, FEAT-013 drag-to-link) and on the pages. Nothing can be taken back today; the panel's History (public/js/views/drawer.js historySection) only records changes, and deletes say "This can't be undone". A slip of a drag or a wrong field is common, so this matters often, but each one can be fixed by hand, so medium, not high. It crosses areas: the page side (a button, Ctrl+Z) is interface, and taking a change back goes through the server's saved changes (public/shared/routes.js applyChange, src/store.js), which also touches server. Open points for a plan: what counts as one action (a quick edit's steps, a drag that moved many tasks), whether deletes and other people's changes since are covered, and how many steps back. A feature, so Propose a plan or Run a discovery round fits next.
---

## History
- 2026-12-08 17:52 created by you (quick-add)
- 2026-12-08 17:58 triaged: suggested interface, medium
- 2026-12-08 18:02 Claude ran discovery round 1 (FEAT-016-discover.html)
- 2026-12-08 18:06 Claude ran discovery round 2 (FEAT-016-discover-2.html) from your round 1 answers (D-132, D-133, D-134)
- 2026-12-08 18:09 Claude ran discovery round 3 (FEAT-016-discover-3.html) from your round 2 answers (D-139, D-140, D-141)
- 2026-12-08 18:51 Claude proposed the plan (FEAT-016-plan.html) from round 3 (D-143 to D-146): a parent in interface with 2 tasks; Claude's calls D-147, D-148 proposed
