---
id: TASK-012
type: task
title: Undo and Redo for changes
status: planned
area: interface
part_of: FEAT-016
rank: 1
source: plan:FEAT-016
created: 2026-12-08
seed: plan:FEAT-016:Undo and Redo for changes: an Undo list in this browser with your last 20 gestures, kept after a reload, Redo until you make a new change; one gesture each (a field until you leave it, a drag with what Apply moved, a quick link, a linked row's new place, a posted update, adding a task, action item or project, a settings change); Undo and Redo buttons in the top bar, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z when you're not typing in a field; a change in another project goes there and opens the task first, then puts it back through the same save path in both storage modes; someone else changed it since: skip it and say so; an undone change leaves no trace in History; tests in both storage modes, dist rebuilt
---
## What it is
An Undo and a Redo for everyday changes: one press takes back your last gesture, anywhere in the app, in both storage modes. Deletes are TASK-013.

- An Undo list in this browser: your last 20 gestures, kept after a reload; Redo until you make a new change (D-134, D-148)
- One gesture each: a field until you leave it, a Gantt drag with what Apply moved, a quick link, a linked row's new place, a posted update, adding a task, action item or project, a settings change (D-132, D-139, D-140, D-145); not Import or Load sample (D-147)
- Undo and Redo buttons in the top bar; Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z when you're not typing in a field
- A change in another project: go there and open the task first, then put it back through the same save path (D-141)
- Someone else changed it since: skip it and say so (D-133); an undone change leaves no trace in History, just its step in a merged entry
- Tests in both storage modes; dist rebuilt

## Why
Part of FEAT-016 (undo button, undoing the last action).

## History
- 2026-12-08 19:26 made from FEAT-016's plan (round FEAT-016-plan), which you approved
