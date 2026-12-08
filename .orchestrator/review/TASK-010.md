---
id: TASK-010
branch: item/TASK-010-critical-paths-on-all-projects
base: item/TASK-009-links-on-all-projects
made: 2026-12-08 08:32
---

## Commits
7754dca TASK-010: Critical paths on All projects' Gantt

## Stat
 browser-tests/portfolio-paths.test.js | 204 ++++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html             |   6 +-
 package.json                          |   2 +-
 public/js/chart/core.js               |   4 +-
 public/js/chart/gantt.js              |  87 ++++++++++++++++++++---
 public/js/ctx.js                      |  12 ++++
 public/js/views/charts.js             |  58 ++++++++++++++--
 public/styles.css                     |   4 ++
 8 files changed, 361 insertions(+), 16 deletions(-)

## Diff
```diff
diff --git a/browser-tests/portfolio-paths.test.js b/browser-tests/portfolio-paths.test.js
new file mode 100644
index 0000000..a879a0a
--- /dev/null
+++ b/browser-tests/portfolio-paths.test.js
@@ -0,0 +1,204 @@
+// Critical paths on All projects (FEAT-014, TASK-010): the Gantt's toolbar has a Critical
+// path control (Off · Each project · Whole portfolio). Each project draws every project's
+// own path, and its tasks join Key items. Pointing at a project's name row shows its phase
+// paths; its "paths" mark keeps them on, and exports show the kept ones. Whole portfolio
+// (what drives a target) comes with TASK-011, so it can't be picked yet.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+// Light (exports) and dark palettes: the screen follows the system's.
+const REDS = ['#c22f2e', '#f08584'];
+const RED = REDS[0];
+const isRed = (color) => REDS.includes(color);
+const PHASE_COLORS = ['#c96a12', '#138a76', '#7a4fc4', '#9a7a0a', '#f0a040', '#3cc9b0', '#b48cf0', '#e0c050'];
+
+// proj: Build ends with the project, so quotes → order → assemble is its critical path, and
+// req → draw drives Design's own finish (a phase path). solo: one phase ending with the
+// project, so a → b is critical and it has no phase path. None of these are key items.
+const projects = () => [
+  project('proj', [
+    task('design', { duration: 1 }),
+    task('req', { parentId: 'design', duration: 5 }),
+    task('draw', { parentId: 'design', duration: 10, deps: [{ taskId: 'req', type: 'FS', lag: 0 }] }),
+    task('quotes', { parentId: 'design', duration: 3 }),
+    task('build', { duration: 1 }),
+    task('order', { parentId: 'build', duration: 20, deps: [{ taskId: 'quotes', type: 'FS', lag: 0 }] }),
+    task('assemble', { parentId: 'build', duration: 15, deps: [{ taskId: 'order', type: 'FS', lag: 0 }] }),
+    task('paint', { parentId: 'build', duration: 5, deps: [{ taskId: 'order', type: 'FS', lag: 0 }] }),
+  ]),
+  project('solo', [
+    task('phase1', { duration: 1 }),
+    task('a', { parentId: 'phase1', duration: 5 }),
+    task('b', { parentId: 'phase1', duration: 5, deps: [{ taskId: 'a', type: 'FS', lag: 0 }] }),
+    task('c', { parentId: 'phase1', duration: 2 }),
+  ]),
+];
+
+// The task rows listed, in order.
+const listed = (page) => page.$$eval('.pane-labels text[data-task]', (els) => [...new Set(els
+  .map((el) => el.getAttribute('data-task')).filter((id) => !id.includes(':')))]);
+// The outline of each task's bar drawn as part of the chart (not the pointed ones).
+const strokes = (page) => page.$$eval('.pane-body rect[data-task]', (els) => {
+  const out = {};
+  for (const el of els) {
+    const id = el.getAttribute('data-task');
+    if (id.includes(':') || id in out || Number(el.getAttribute('height')) < 14) continue;
+    out[id] = el.getAttribute('stroke');
+  }
+  return out;
+});
+// Arrows drawn, by colour, leaving out the pointed ones unless they're showing.
+const arrowColors = (page) => page.$$eval('.pane-body g', (els) => els
+  .filter((g) => g.querySelector('polyline') && getComputedStyle(g).display !== 'none')
+  .map((g) => g.querySelector('polyline').getAttribute('stroke')));
+// The phase-path outlines shown for pointing, and which are on show.
+const pointedShown = (page, id) => page.$$eval(`.pane-body [data-paths="${id}"]`, (els) => els
+  .filter((el) => getComputedStyle(el).display !== 'none').length);
+const pressed = (page) => page.$eval('.path-choice [aria-pressed=true]', (el) => el.textContent);
+const choosePath = (page, text) => pressText(page, '.path-choice button', text);
+const chooseDetail = (page, text) => pressText(page, '.toolbar [aria-label=Detail] button', text);
+const legend = (page) => page.$$eval('.legend span', (els) => els.map((el) => el.textContent));
+const mark = (page, id) => page.$(`.pane-labels rect[data-task="paths:${id}"]`);
+
+const exported = async (page) => {
+  await page.evaluate(() => {
+    window.__made = [];
+    const make = URL.createObjectURL;
+    URL.createObjectURL = (blob) => {
+      window.__made.push(blob);
+      return make(blob);
+    };
+  });
+  await page.click('[data-action=export]');
+  await page.waitForFunction(() => window.__made.some((b) => b.type.startsWith('image/svg')));
+  const svg = await page.evaluate(() => window.__made.findLast((b) => b.type.startsWith('image/svg')).text());
+  await page.keyboard.press('Escape');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+  return svg;
+};
+
+describe('Critical paths on All projects', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, body, hash = '#/portfolio/gantt') => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash, viewport: { width: 1400, height: 900 } });
+    let problems;
+    try {
+      await app.page.waitForSelector('.pane-body');
+      await body(app.page);
+    } finally {
+      problems = await app.close();
+    }
+    assert.deepEqual(problems, []);
+  });
+
+  scenario('Off is the default: no red, Key items as before, Whole portfolio not yet pickable', async (page) => {
+    assert.equal(await pressed(page), 'Off');
+    assert.deepEqual(await listed(page), []);
+    assert.ok(!(await legend(page)).includes('Critical path'));
+    const whole = await page.$eval('.path-choice [data-path=portfolio]', (el) => ({ text: el.textContent, disabled: el.disabled }));
+    assert.deepEqual(whole, { text: 'Whole portfolio', disabled: true });
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('order')));
+    assert.ok(!Object.values(await strokes(page)).some(isRed));
+  });
+
+  scenario('Each project draws every project\'s own path, and its tasks join Key items', async (page) => {
+    await choosePath(page, 'Each project');
+    await soon(async () => assert.equal(await pressed(page), 'Each project'));
+    assert.deepEqual(await listed(page), ['quotes', 'order', 'assemble', 'a', 'b'], 'critical tasks join Key items');
+    const s = await strokes(page);
+    for (const id of ['quotes', 'order', 'assemble', 'a', 'b']) assert.ok(isRed(s[id]), id);
+    assert.ok((await legend(page)).includes('Critical path'));
+    // The path's own arrows are drawn with it, though Links is Between projects.
+    assert.equal((await arrowColors(page)).filter(isRed).length, 3);
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('paint')));
+    const all = await strokes(page);
+    assert.equal(all.paint, null, 'paint has float');
+    assert.equal(all.c, null);
+    assert.ok(isRed(all.order));
+  });
+
+  scenario('Links None leaves the path red but draws no arrows', async (page) => {
+    await choosePath(page, 'Each project');
+    await pressText(page, '.links-choice button', 'None');
+    await soon(async () => assert.deepEqual(await arrowColors(page), []));
+    assert.ok(isRed((await strokes(page)).order));
+  });
+
+  scenario('the setting is kept in this browser', async (page) => {
+    await choosePath(page, 'Each project');
+    await soon(async () => assert.equal(await pressed(page), 'Each project'));
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await soon(async () => assert.equal(await pressed(page), 'Each project'));
+    assert.ok(isRed((await strokes(page)).order));
+    await choosePath(page, 'Off');
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await soon(async () => assert.equal(await pressed(page), 'Off'));
+    assert.deepEqual(await listed(page), []);
+  });
+
+  scenario('pointing at a project\'s name row shows its phase paths', async (page) => {
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('draw')));
+    assert.ok(await mark(page, 'proj'), 'proj has a paths mark');
+    assert.equal(await mark(page, 'solo'), null, 'solo has no phase path of its own');
+    assert.equal(await pointedShown(page, 'proj'), 0);
+    assert.equal((await strokes(page)).req, null, 'not drawn until pointed at');
+    await page.hover('.pane-labels text[data-task="project:proj"]');
+    // req and draw outlined, and the arrow between them.
+    await soon(async () => assert.equal(await pointedShown(page, 'proj'), 3));
+    const color = await page.$eval('.pane-body rect[data-paths="proj"]', (el) => el.getAttribute('stroke'));
+    assert.ok(PHASE_COLORS.includes(color), color);
+    await page.hover('.pane-labels text[data-task="draw"]');
+    await soon(async () => assert.equal(await pointedShown(page, 'proj'), 0), 'a task row is not the name row');
+    await page.hover('.pane-labels text[data-task="project:proj"]');
+    await soon(async () => assert.equal(await pointedShown(page, 'proj'), 3));
+    await page.mouse.move(5, 5);
+    await soon(async () => assert.equal(await pointedShown(page, 'proj'), 0));
+  });
+
+  scenario('the paths mark keeps them on, adds them to Key items, and lets them go', async (page) => {
+    assert.deepEqual(await listed(page), []);
+    await page.click('.pane-labels rect[data-task="paths:proj"]');
+    await soon(async () => assert.deepEqual(await listed(page), ['req', 'draw']));
+    const s = await strokes(page);
+    assert.ok(PHASE_COLORS.includes(s.req), s.req);
+    assert.equal(s.draw, s.req);
+    assert.ok((await legend(page)).includes('proj · design path'));
+    assert.ok((await arrowColors(page)).includes(s.req), 'the arrow between them too');
+    await page.mouse.move(5, 5);
+    assert.ok(PHASE_COLORS.includes((await strokes(page)).req), 'still on without pointing');
+    await page.click('.pane-labels rect[data-task="paths:proj"]');
+    await soon(async () => assert.deepEqual(await listed(page), []));
+    assert.ok(!(await legend(page)).includes('proj · design path'));
+  });
+
+  scenario('exports show the path and the kept phase paths, never the pointed ones', async (page) => {
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('draw')));
+    const off = await exported(page);
+    assert.ok(!off.includes(`stroke="${RED}"`));
+    assert.ok(!PHASE_COLORS.some((c) => off.includes(`stroke="${c}"`)), 'phase paths shown only by pointing are left out');
+    await choosePath(page, 'Each project');
+    await page.click('.pane-labels rect[data-task="paths:proj"]');
+    await soon(async () => assert.ok(PHASE_COLORS.includes((await strokes(page)).req)));
+    const on = await exported(page);
+    assert.ok(on.includes(`stroke="${RED}"`));
+    assert.match(on, /Critical path/);
+    assert.match(on, /proj · design path/);
+    assert.ok(PHASE_COLORS.some((c) => on.includes(`stroke="${c}"`)));
+    assert.doesNotMatch(on, />paths</, 'the mark is screen-only');
+  });
+
+  scenario('a project\'s own Gantt keeps its own Critical path box', async (page) => {
+    assert.equal(await page.$('.path-choice'), null);
+    assert.equal(await mark(page, 'proj'), null);
+    assert.ok(isRed((await strokes(page)).order));
+  }, '#/p/proj/gantt');
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 1d59ecd..1a5f0c7 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -144,6 +144,7 @@ input[type=range] { width: 100%; accent-color: var(--accent); }
 .seg { display: inline-flex; padding: 2px; background: var(--surface-3); border-radius: 8px; }
 .seg button { border: 0; background: transparent; padding: 4px 10px; min-height: 28px; border-radius: 6px; font-size: 12.5px; font-weight: 550; color: var(--ink-2); cursor: pointer; white-space: nowrap; }
 .seg button[aria-pressed=true] { background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgb(0 0 0 / 12%); }
+.seg button:disabled { opacity: .5; cursor: default; }
 
 /* ---- App shell ---- */
 #app { display: flex; flex-direction: column; height: 100dvh; }
@@ -255,6 +256,9 @@ table.grid { width: 100%; border-collapse: collapse; }
 .pane-labels:hover [data-hide] { opacity: 0.55; }
 .pane-labels:hover [data-hide]:hover { opacity: 1; }
 @media (hover: none) { .pane-labels [data-hide] { opacity: 0.55; } }
+/* A project's phase paths on All projects: shown while its name row is pointed at (D-086). */
+.pane-body [data-paths] { display: none; pointer-events: none; }
+.pane-body [data-paths][data-on] { display: inline; }
 .hidden-tasks { width: auto; max-width: 220px; }
 .chart-scroll svg text { user-select: none; -webkit-user-select: none; }
 [data-task] { cursor: pointer; }
@@ -443,7 +447,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff item/TASK-009-links-on-all-projects...item/TASK-010-critical-paths-on-all-projects`
