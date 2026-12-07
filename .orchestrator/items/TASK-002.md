---
id: TASK-002
type: task
title: Keep dist/project-tracker.html from falling behind the code
status: verified
effort: S
source: Claude
created: 2026-12-03
suggest_area: build
suggest_priority: medium
suggest_type: task
suggest_why: Every client change can silently leave the committed file stale. Session of 2026-11-30.
approved: Proposed fix · 2026-12-06 14:05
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
- 2026-12-06 Paused: build-static.js failed on a CRLF checkout of public/index.html. You picked B (.gitattributes). Finished on 1019810.

## Summary
- **New test** `test/static-build.test.js`, part of `npm test`. It builds into a temp folder and compares the result with `dist/project-tracker.html`, ignoring `\r`. If they differ it fails with "dist is out of date: run `npm run build:static`". The build script and the app are unchanged.
- **`.gitattributes`** (your choice, option B): `public/** text=auto eol=lf`. In a fresh checkout with `core.autocrlf true`, which includes every worktree, `public/index.html` had CRLF. The build script then stopped with "index.html no longer has …". Now public/ checks out with LF everywhere, so every checkout builds the same bytes.
- **`dist/` rebuilt.** It had been built from a CRLF checkout and was missing the BUG-014 `settle` change.
- All of this is in one commit on `item/TASK-002-keep-dist-project-tracker-html`: 1019810.

## Evidence
- `node --test test/static-build.test.js` on the old `dist/`: **fails** with "dist is out of date: run `npm run build:static`".
- `npm run build:static` wrote `dist\project-tracker.html` (835 KB, 23 modules). The test then **passes**.
- I took the old file and turned its escaped `\r\n` into `\n`. It still differs from the new build at line 446, and the new build has BUG-014's `settled = Math.max(bound, dates.get(leaf).start)`. So the old file really was stale, not just different in line endings.
- I added `// stale check` to the end of `public/shared/preview.js`, and the test **failed**. After I restored the file, it **passed** again.
- `npm test`: 341 tests, 341 pass, 0 fail.
- `node --test --test-force-exit browser-tests/static.test.js` on the rebuilt file: 3 tests, 3 pass.
- In the worktree, after re-checkout, `git ls-files --eol public` shows all 28 files as `w/lf`.

**To check:** after the merge, run `npm test` on master. Then open `dist/project-tracker.html` from disk and check that it loads and that firm-lead dates settle as in the served app. To see the guard work, change any file in `public/` without rebuilding: `npm test` should fail with "dist is out of date".

## History
- 2026-12-03 15:30 Claude drafted it from docs/session-log.md
- 2026-12-03 18:54 you kept it for later (a possible future task)
- 2026-12-06 14:05 Claude proposed a fix: a test comparing a fresh build to dist/ (dist is stale now, since BUG-014)
- 2026-12-06 14:41 you approved Claude's fix (Proposed fix · 2026-12-06 14:05)
- 2026-12-06 18:18 you pressed Merge & done; waiting for Claude to merge
- 2026-12-06 18:22 Merged into master (27a3bd4); worktree and branch removed. Re-checked out master's public/ with LF so the new test passes (341/341)
