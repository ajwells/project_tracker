---
id: FEAT-011
type: feature
title: queue merges, rebase and test before merging
status: inbox
source: you
created: 2026-12-06
suggest_area: testing
suggest_priority: medium
suggest_type: feature
suggest_links: TASK-002, D-032
suggest_why: It's about how finished branches land on master: one at a time, each brought up to date with master first, and tested before it merges. Testing is the closest area, since the point is that master's tests pass after every merge. It already bites. Parallel builds are common now, and today's BUG-016 merge (7552d64) conflicted on dist/project-tracker.html and had to be settled by hand, as the TASK-002 chat (14:22) predicted. Nothing runs `npm test` on master after a merge either (master passes the dist/ check right now). Medium, because nothing is broken yet, but every parallel build risks it. Links: TASK-002 (the dist/ check, and that chat about merges) and D-032 (merge against master). Much of this is how the Tracker's Merge & done works, which lives in the project-orchestrator plugin, not in this repo, so a discovery round should first settle which side it goes in.
---

## History
- 2026-12-06 21:34 created by you (quick-add)
- 2026-12-06 21:40 Claude suggested triage: testing, medium
