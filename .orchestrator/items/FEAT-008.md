---
id: FEAT-008
type: feature
title: Hiding projects from all projects view
status: verified
source: you
created: 2026-12-04
round: FEAT-008-plan.html
effort: M
area: interface
branch: item/FEAT-008-hiding-projects-from-all-proje
---

## Summary
- **Saved with the project**: a project can carry `hidden: true`. It's saved in both storage modes (server and this browser), checked on update (anything but true/false is refused), kept by export, and restored by import. New projects start visible, and older files without the flag load as visible. Unhiding removes the flag, so visible projects' data looks exactly as before.
- **Project settings**: a "Hide from All projects" box (only in an existing project's settings, not New project).
- **All projects**: a hidden project is left out of the project cards, the tiles, Needs attention, and the All projects Gantt, Timeline and Links tabs. The header count ("N projects") counts only what's shown.
- **Cross-project links tile and Links tab**: count and list only links whose **both ends** are on show, so the number matches the Links tab.
- **"Show N hidden projects"**: a box at the top right of every All projects tab, shown only when something is hidden. Ticking it brings hidden projects back on all four tabs until the page reloads.
- **Sidebar**: visible projects as before; hidden ones sit under a collapsed "Hidden (N)" group at the bottom. It opens by itself when the current page is a hidden project, and stays open once you open it (until reload).
- **Scheduling untouched**: links to and from a hidden project still move dates, and still show as external rows on a visible project's own Gantt. A hidden project's own Tasks, Gantt, Timeline and Links pages work as before.
- **timeline.js change, for the merge with FEAT-007**: `portfolioGroups(state, scope, colorFn)` got a 4th parameter `projects = state.projects` and now maps over `projects` instead of `state.projects`; `renderTimelineView` in `views/charts.js` passes `ctx.portfolioProjects()`. `gantt.js` `portfolioRows` got the same as an option (`{ projects }`). `state` stays whole so task lookups still see every project.
- The single-file build (`dist/project-tracker.html`) was **not** rebuilt here, so parallel branches don't clash on it; rebuild it once after merging.

## Evidence
- Commit `e220298` on `item/FEAT-008-hiding-projects-from-all-proje`.
- Logic tests: `npm test` **301 passed, 0 failed** (was 293; 8 new in `test/hidden-projects.test.js`: new project visible, set and clear, non-boolean refused, export/import round trip, old file and bad flag load visible, hidden project's link still moves the other project, local mode keeps it across reload, server saves it to disk and refuses a bad one).
- Browser tests: new `browser-tests/hidden-projects.test.js` **10 passed** (overview cards/tiles/Needs attention; Show hidden on all tabs and reload clearing it; portfolio Gantt; Timeline; Links; sidebar Hidden group opening the project's own pages; link from a hidden project on a visible project's Gantt; hide and unhide via Project settings in server mode and in browser mode; nothing hidden means no box and no group). Added to `test:browser` before `static.test.js`.
- Full `npm run test:browser` (BROWSER_TEST_CONCURRENCY=4): **280 tests, 277 passed, 0 failed, 3 cancelled**. The 3 cancelled are `static.test.js` (the single-file build fails in the worktree on CRLF line endings: "index.html no longer has <script src=/vendor/pptxgen.bundle.js>"), known and unrelated.
- Breakage checks (each rule broken on its own, tests run, file restored exactly): flag not saved on update (logic 5 fail, browser 2 fail); flag dropped on import (logic 1, browser 8); overview ignores flag (browser 3); tile counts every link (browser 3); portfolio Gantt ignores it (browser 1); portfolio Timeline ignores it (browser 1); portfolio Links ignores it (browser 2); Show hidden ignored (browser 1); header counts every project (browser 2); sidebar lists hidden normally (browser 3); Hidden group not opened for the current hidden project (browser 3); settings box not sent (browser 2). **12 of 12 caught.**
- Note: the main repo's `node_modules` was emptied at 21:25 while this ran (not by this item), so the browser runs used puppeteer-core 25.16.0 from a scratch install via a Node resolve hook; nothing in the repo or node_modules was changed for that.

![All projects with one project hidden: two cards, tiles count only those, the Show 1 hidden project box, and Hidden (1) in the sidebar](shots/FEAT-008/213217-feat008-all-projects.png)
![Project settings with Hide from All projects ticked](shots/FEAT-008/213217-feat008-settings.png)

**To check:** PowerPoint/SVG export of the All projects Gantt and Timeline with a project hidden (follows the same filtered rows, but not tested); merging timeline.js with FEAT-007; the dist rebuild after merge; restoring the main repo's node_modules (`npm install`).

## What gets built
From round FEAT-008-plan.html:
- [ ] Store: a saved "hidden" setting on a project (server and local mode), checked on update, kept by export and import; logic tests
- [ ] Project settings: a "Hide from All projects" box
- [ ] All projects: hidden projects left out of the cards, tiles and Needs attention, and the All projects Gantt, Timeline and Links; "Show N hidden projects" until reload
- [ ] Sidebar: a collapsed "Hidden (N)" group at the bottom
- [ ] Browser tests: hide and unhide, the tiles' counts, each All projects tab, Show hidden, a hidden project's own page and a cross-project link still working; dist rebuilt

## History
- 2026-12-04 21:06 created by you (quick-add)
- 2026-12-04 21:12 Claude suggested triage: area interface, priority medium
- 2026-12-04 21:20 Claude drafted the plan page (FEAT-008-plan.html), no discovery round: all choices are Claude's picks
- 2026-12-04 21:13 planned through round FEAT-008-plan.html (you approved the plan): area interface, 5 build line(s) as its checklist
- 2026-12-04 21:14 you pressed Start (in parallel with BUG-010)
- 2026-12-04 21:30 Claude started it in parallel with BUG-010, in its own worktree
- 2026-12-04 21:33 Claude finished it on item/FEAT-008-hiding-projects-from-all-proje (e220298): done, waiting for your review
- 2026-12-04 21:34 you pressed Merge & done; waiting for Claude to merge
- 2026-12-04 21:36 Claude merged it into master (02d58be), resolving the Timeline and test-list overlap with FEAT-007, rebuilt dist, removed its worktree and branch
