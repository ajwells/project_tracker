---
id: TASK-013
type: task
title: Undo for deletes
status: planned
area: interface
part_of: FEAT-016
rank: 2
source: plan:FEAT-016
created: 2026-12-08
seed: plan:FEAT-016:Undo for deletes: deleting a task (with subtasks, history and the links others had to it), an action item or a project keeps a copy with the Undo list in this browser; Undo puts it back as it was, with its links and history, and dates move back; the "Are you sure?" box stays for every delete and says "You can undo this", and a copy too big to keep says "This can't be undone", as today; tests in both storage modes, including a delete too big to keep, dist rebuilt
---
## What it is
Deletes become undoable too: deleting a task, an action item or a whole project keeps a copy so Undo can bring it back as it was. Builds on TASK-012's Undo list.

- The copy (a task with its subtasks, history and the links other tasks had to it; an action item; a project) is kept with the Undo list in this browser (D-143)
- Undo puts it back as it was: same task, links and history, and dates move back
- The "Are you sure?" box stays for every delete and says "You can undo this"; a copy too big to keep says "This can't be undone", as today (D-143, D-144)
- Tests in both storage modes, including a delete too big to keep; dist rebuilt

## Why
Part of FEAT-016 (undo button, undoing the last action).

## History
- 2026-12-08 19:26 made from FEAT-016's plan (round FEAT-016-plan), which you approved
