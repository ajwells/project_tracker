---
id: TASK-002
type: task
title: Keep dist/project-tracker.html from falling behind the code
status: doing
effort: S
source: Claude
created: 2026-12-03
suggest_area: build
suggest_priority: medium
suggest_type: task
suggest_why: Every client change can silently leave the committed file stale. Session of 2026-11-30.
approved: Proposed fix · 2026-12-06 14:05
rank: 1
branch: item/TASK-002-keep-dist-project-tracker-html
worktree: C:\Users\Tabarious\WebstormProjects\project_tracker-worktrees\TASK-002
---

## Notes
- `dist/` is in git since 2026-11-30, but nothing rebuilds it on commit.
- Options from the log: a pre-commit hook running `npm run build:static`, or a test comparing a fresh build to the committed file.

## Proposed fix · 2026-12-06 14:05
- **A test, not a hook:** add `test/static-build.test.js` to `npm test`. It runs `scripts/build-static.js` into a temp folder, as `test/api.test.js` already does with `mkdtempSync(tmpdir())`, and checks that the result matches `dist/project-tracker.html`. If they differ, it fails with "dist is out of date: run `npm run build:static`". The build script and the app stay as they are.
- **Line endings:** this checkout has `core.autocrlf true`, so the committed file has CRLF and a fresh build has LF. The test compares them with `\r` removed. Without that it would always fail. I checked that the build gives the same bytes on every run (two runs, identical), so the comparison is reliable.
- **Why not a pre-commit hook:** `.git/hooks` isn't in git, so it would only guard this copy. Also Node isn't on PATH here (it's WebStorm's copy), so a hook run from git would fail or need a hard-coded path. The test runs wherever `npm test` does, and it also catches a commit made from WebStorm.
- **Risk:** small. The test adds about a second to `npm test`. One thing it shows straight away: **dist is stale right now.** A build from master differs from the committed file at line 12. `dist/` was last built at f92d439 (BUG-002), so it most likely lacks the BUG-014 change to `settle`. So the same change should rebuild and commit `dist/` (`npm run build:static`).
- **Test:** the new test passes after the rebuild. To check that it catches a stale file, add a comment to one module in `public/shared/` and the test should fail. Then take the comment out. The full `npm test` must pass, and `browser-tests/static.test.js` should still pass on the rebuilt file.

## Progress
- 2026-12-06 Building the approved fix in worktree TASK-002: test/static-build.test.js and a rebuilt dist/.

## History
- 2026-12-03 15:30 Claude drafted it from docs/session-log.md
- 2026-12-03 18:54 you kept it for later (a possible future task)
- 2026-12-06 14:05 Claude proposed a fix: a test comparing a fresh build to dist/ (dist is stale now, since BUG-014)
- 2026-12-06 14:41 you approved Claude's fix (Proposed fix · 2026-12-06 14:05)
