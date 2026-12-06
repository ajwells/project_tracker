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
