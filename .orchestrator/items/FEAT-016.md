---
id: FEAT-016
type: feature
title: undo button, undoing the last action
status: split
source: you
created: 2026-12-08
round: FEAT-016-plan.html
area: interface
tasks: TASK-012, TASK-013
---

## Tasks
From round FEAT-016-plan:
- TASK-012: Undo and Redo for changes: an Undo list in this browser with your last 20 gestures, kept after a reload, Redo until you make a new change; one gesture each (a field until you leave it, a drag with what Apply moved, a quick link, a linked row's new place, a posted update, adding a task, action item or project, a settings change); Undo and Redo buttons in the top bar, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z when you're not typing in a field; a change in another project goes there and opens the task first, then puts it back through the same save path in both storage modes; someone else changed it since: skip it and say so; an undone change leaves no trace in History; tests in both storage modes, dist rebuilt
- TASK-013: Undo for deletes: deleting a task (with subtasks, history and the links others had to it), an action item or a project keeps a copy with the Undo list in this browser; Undo puts it back as it was, with its links and history, and dates move back; the "Are you sure?" box stays for every delete and says "You can undo this", and a copy too big to keep says "This can't be undone", as today; tests in both storage modes, including a delete too big to keep, dist rebuilt

## History
- 2026-12-08 17:52 created by you (quick-add)
- 2026-12-08 17:58 triaged: suggested interface, medium
- 2026-12-08 18:02 Claude ran discovery round 1 (FEAT-016-discover.html)
- 2026-12-08 18:06 Claude ran discovery round 2 (FEAT-016-discover-2.html) from your round 1 answers (D-132, D-133, D-134)
- 2026-12-08 18:09 Claude ran discovery round 3 (FEAT-016-discover-3.html) from your round 2 answers (D-139, D-140, D-141)
- 2026-12-08 18:51 Claude proposed the plan (FEAT-016-plan.html) from round 3 (D-143 to D-146): a parent in interface with 2 tasks; Claude's calls D-147, D-148 proposed
- 2026-12-08 19:26 planned through round FEAT-016-plan (you approved the plan): area interface, a parent with 2 task(s) (TASK-012, TASK-013)
