---
id: TASK-002
---

## you · 2026-12-06 14:16
how would this cover merging separate branches into master

## Claude · 2026-12-06 14:22
Not well on its own. The test checks whatever commit it runs on, so it only catches a merge problem if `npm test` runs on master after the merge, and nothing in the merge step does that now. There are two cases:

- **The branch didn't rebuild `dist/`:** the merge goes through cleanly, but `dist/` is stale. BUG-014 is exactly this case. The test would have failed on that branch before review, so this case is covered, as long as the tests run on the branch.
- **Two branches both rebuilt it** (likely with parallel builds): all 23 modules sit on **one line** of `dist/project-tracker.html` (line 446, about 340 KB). Any two branches that touch client code will **always conflict** on that line, and neither side's version is right for the merged code. The only correct fix is to rebuild after merging.

So I'd add one rule to the proposal: **`dist/` is rebuilt on master as part of each merge.** After `git merge --no-ff`, if the merge touched `public/` or `dist/`, run `npm run build:static`. That also settles a conflict on `dist/`, because the rebuilt file replaces both sides. Then commit the rebuilt file in the merge commit and run `npm test`. The test still guards the branches, and the rebuild keeps master right however many branches land.

A simpler option: branches never commit `dist/`, and only the merge rebuilds it. Then there are no conflicts at all, but the test would have to skip on branches, which weakens it. I'd keep the first option.

Want me to rewrite the Proposed fix with the merge-time rebuild added? I'd also write it up as a proposed decision, since it changes how merges are done in this project.

## Claude · 2026-12-06 14:42
I hit a snag building the approved fix, and it needs your call because the fix said the build script stays as it is.

- **The build script fails in a fresh checkout.** This worktree (like any new clone here, with `core.autocrlf true`) has CRLF line endings in `public/index.html`. `scripts/build-static.js` looks for `<script src="/vendor/pptxgen.bundle.js" defer></script>\n` with a plain `\n`, doesn't find it, and stops with "index.html no longer has …". The main repo only works because its `public/` files happen to have LF.
- **So the new test can't pass here as approved:** the build itself errors out before any comparison. It would also fail for any build helper working in a worktree.
- **My pick (A):** one small change to `build-static.js`: remove `\r` from each file it reads, so every checkout gives the same LF build. The test stays as proposed.
- **(B)** add a `.gitattributes` that checks `public/` out with LF. That also works, but it changes how git checks out files for every clone, and it doesn't protect against an editor saving CRLF.
- **(C)** keep the script as it is. The test would then only pass in the main repo, and I can't run it in this worktree.

Which one? A, B or C.

## you · 2026-12-06 14:43
b
