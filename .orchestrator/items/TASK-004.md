---
id: TASK-004
type: task
title: Stronger negative-float check in the tests
status: later
effort: M
source: Claude
created: 2026-12-03
suggest_area: testing
suggest_priority: low
suggest_type: task
suggest_why: Test coverage, not a user-facing bug. Problems to handle #5.
---

## Notes
- The brute-force check can't confirm negative float amounts, because moving one task can be held up by another task's set start. Only hand-worked tests check the amounts.
- A stronger check would move the task together with what it drives.

## History
- 2026-12-03 15:30 Claude drafted it from docs/session-log.md
- 2026-12-03 18:54 you kept it for later (a possible future task)
