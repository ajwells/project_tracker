---
id: TASK-002
type: task
title: Keep dist/project-tracker.html from falling behind the code
status: later
effort: S
source: Claude
created: 2026-12-03
suggest_area: build
suggest_priority: medium
suggest_type: task
suggest_why: Every client change can silently leave the committed file stale. Session of 2026-11-30.
---

## Notes
- `dist/` is in git since 2026-11-30, but nothing rebuilds it on commit.
- Options from the log: a pre-commit hook running `npm run build:static`, or a test comparing a fresh build to the committed file.

## History
- 2026-12-03 15:30 Claude drafted it from docs/session-log.md
- 2026-12-03 18:54 you kept it for later (a possible future task)
