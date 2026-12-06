---
id: TASK-001
type: task
title: Security: decide on exposure while listening on every interface
status: later
effort: M
source: Claude
created: 2026-12-03
suggest_area: server
suggest_priority: medium
suggest_type: task
suggest_why: Raised and not acted on; binding to all interfaces was your choice, so this is a decision to make rather than a bug. Open items, Security.
---

## Notes
- No password is set and the server binds all interfaces (LAN and Tailscale-style addresses). Anyone who can reach them can read `data/store.json`'s projects, and with `SAVE_DATA=true` edit everything.
- DNS rebinding protection went with the local-only host check. Offer still open: accept only IP addresses and this computer's host names.
- `APP_PASSWORD` is sent unencrypted over HTTP.

## History
- 2026-12-03 15:30 Claude drafted it from docs/session-log.md
- 2026-12-03 18:54 you kept it for later (a possible future task)
