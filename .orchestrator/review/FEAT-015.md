---
id: FEAT-015
branch: item/FEAT-015-hide-phases-on-project-charts
base: master
made: 2026-12-08 08:21
---

## Commits
229672a FEAT-015: hide phases on All projects, one hidden list kept in this browser

## Stat
 browser-tests/hide-phases-portfolio.test.js | 157 ++++++++++++++++++++++++++++++++++++++++++++++++
 browser-tests/hide-tasks.test.js            |  13 ++--
 dist/project-tracker.html                   |   2 +-
 package.json                                |   2 +-
 public/js/chart/gantt.js                    |  13 +++-
 public/js/chart/timeline.js                 |  23 ++++---
 public/js/ctx.js                            |  51 +++++++++++++++-
 public/js/views/charts.js                   |  17 +++---
 8 files changed, 250 insertions(+), 28 deletions(-)

## Diff
```diff
diff --git a/browser-tests/hide-phases-portfolio.test.js b/browser-tests/hide-phases-portfolio.test.js
new file mode 100644
index 0000000..e8fa0cb
--- /dev/null
+++ b/browser-tests/hide-phases-portfolio.test.js
@@ -0,0 +1,157 @@
+// Hiding phases on All projects (FEAT-015): the eye from a project's Gantt (TASK-007) is on
+// the All tasks rows too; a hidden phase takes its tasks off the All projects Gantt, Timeline
+// and exports; one list serves every chart, kept in this browser after a reload.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+const projects = () => [
+  {
+    ...project('proj', [
+      task('phase', { start: '2026-11-30', duration: 1 }),
+      task('orders', { parentId: 'phase', start: '2026-11-30', duration: 10 }),
+      task('gate', { parentId: 'phase', startSet: false, duration: 0, milestone: true, deps: [{ taskId: 'orders', type: 'FS', lag: 0 }] }),
+      task('build', { start: '2026-12-20', duration: 10 }),
+      task('launch', { start: '2027-01-10', duration: 0, milestone: true }),
+    ]),
+    name: 'CSP V3',
+  },
+  project('other', [task('ops', { start: '2026-12-01', duration: 20 })]),
+];
+
+const names = (page) => page.$$eval('.pane-labels text[data-task]', (els) => els
+  .map((el) => el.getAttribute('data-task')).filter((k) => !k.includes(':')));
+const hiddenOptions = (page) => page.$$eval('select[data-action=hidden] option', (els) => els.map((el) => el.textContent));
+const projectBar = (page) => page.$eval('.pane-body rect[data-task="project:proj"]', (el) => ({ x: el.getAttribute('x'), w: el.getAttribute('width') }));
+const hide = async (page, id) => {
+  await page.hover('.pane-labels');
+  await page.click(`.pane-labels [data-task="hide:${id}"]`);
+};
+const allTasks = async (page) => {
+  await pressText(page, '.seg button', 'All tasks');
+  await soon(async () => assert.ok((await names(page)).includes('ops')));
+};
+// The export preview's SVG, caught as the page makes it, since the page may not fetch blobs.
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
+describe('hiding phases on All projects', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, hash, body) => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash, viewport: { width: 1400, height: 900 } });
+    let problems;
+    try {
+      await body(app.page);
+    } finally {
+      problems = await app.close();
+    }
+    assert.deepEqual(problems, []);
+  });
+
+  scenario('the eye in All tasks hides a phase with its tasks; the project bar keeps its dates', '#/portfolio/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    assert.equal(await page.$('.pane-labels [data-task^="hide:"]'), null, 'Key items has no eye (D-099)');
+    await allTasks(page);
+    assert.deepEqual(await names(page), ['phase', 'orders', 'gate', 'build', 'launch', 'ops']);
+    assert.equal((await page.$$('.pane-labels [data-task^="hide:"]')).length, 6, 'an eye on every task row, none on project rows');
+    assert.equal(await page.$('select[data-action=hidden]'), null);
+    const bar = await projectBar(page);
+
+    await hide(page, 'phase');
+    await soon(async () => assert.deepEqual(await names(page), ['build', 'launch', 'ops']));
+    assert.deepEqual(await projectBar(page), bar, 'the project bar keeps its real dates (D-088)');
+    assert.match(await page.$eval('.pane-body rect[data-task="project:proj"]', (el) => el.getAttribute('data-tip')), /Nov 30/);
+    assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › phase']);
+
+    await pressText(page, '.seg button', 'Key items');
+    await soon(async () => assert.ok((await names(page)).includes('launch')));
+    assert.ok(!(await names(page)).includes('gate'), 'Key items leaves the hidden phase\'s milestone out');
+
+    // The same list on the project's own chart (D-087).
+    await page.evaluate(() => { location.hash = '#/p/proj/gantt'; });
+    await soon(async () => assert.deepEqual(await names(page), ['build', 'launch']));
+    assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show phase']);
+  });
+
+  scenario('a hide made on a project\'s chart shows on All projects, lasts after a reload, and Show all brings it back', '#/p/proj/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await hide(page, 'orders');
+    await soon(async () => assert.ok(!(await names(page)).includes('orders')));
+
+    await page.reload();
+    await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
+    await page.waitForSelector('.pane-body');
+    await allTasks(page);
+    assert.ok(!(await names(page)).includes('orders'), 'kept after a reload (D-090)');
+    assert.ok((await names(page)).includes('gate'));
+    assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › orders']);
+
+    await page.select('select[data-action=hidden]', '*');
+    await soon(async () => assert.equal(await page.$('select[data-action=hidden]'), null));
+    assert.ok((await names(page)).includes('orders'));
+    await page.reload();
+    await page.waitForSelector('.pane-body');
+    await allTasks(page);
+    assert.ok((await names(page)).includes('orders'), 'Show all lasts after a reload too');
+  });
+
+  scenario('the All projects Timeline leaves a hidden phase and its tasks out', '#/portfolio/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await allTasks(page);
+    await hide(page, 'phase');
+    await soon(async () => assert.ok(!(await names(page)).includes('phase')));
+
+    await page.evaluate(() => { location.hash = '#/portfolio/timeline'; });
+    await page.waitForSelector('.chart-card svg');
+    await soon(async () => assert.ok(await page.$('.chart-card [data-task=launch]')));
+    for (const id of ['phase', 'orders', 'gate']) assert.equal(await page.$(`.chart-card [data-task=${id}]`), null, `${id} is left out of Key items`);
+    assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › phase']);
+    await pressText(page, '.seg button', 'All tasks');
+    await soon(async () => assert.ok(await page.$('.chart-card [data-task=build]')));
+    for (const id of ['phase', 'orders', 'gate']) assert.equal(await page.$(`.chart-card [data-task=${id}]`), null, `${id} is left out of All tasks`);
+  });
+
+  scenario('exports of All projects leave hidden phases out and say how many are hidden', '#/portfolio/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await allTasks(page);
+    await hide(page, 'phase');
+    await soon(async () => assert.ok(!(await names(page)).includes('phase')));
+    const gantt = await exported(page);
+    assert.match(gantt, />3 tasks hidden</);
+    assert.doesNotMatch(gantt, />orders</);
+    assert.match(gantt, />build</);
+    assert.doesNotMatch(gantt, /data-hide/, 'no eyes in an export');
+
+    await page.evaluate(() => { location.hash = '#/portfolio/timeline'; });
+    await page.waitForSelector('.chart-card svg');
+    const timeline = await exported(page);
+    assert.match(timeline, />3 tasks hidden</);
+    assert.doesNotMatch(timeline, />gate</);
+  });
+
+  scenario('hides of tasks no longer in the data are dropped', '#/portfolio/gantt', async (page) => {
+    await page.evaluate(() => localStorage.setItem('tracker.hidden', JSON.stringify(['gone', 'orders'])));
+    await page.reload();
+    await page.waitForSelector('.pane-body');
+    await soon(async () => assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('tracker.hidden'))), ['orders']));
+    assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › orders']);
+  });
+});
diff --git a/browser-tests/hide-tasks.test.js b/browser-tests/hide-tasks.test.js
index 20b5359..80ff8be 100644
--- a/browser-tests/hide-tasks.test.js
+++ b/browser-tests/hide-tasks.test.js
@@ -1,6 +1,6 @@
 // Hiding tasks from a project's charts (FEAT-005, TASK-007): the eye beside a name hides
 // it, the chart's dates fit what's left, and a summary reaching further is cut at the edge.
-// Hides reach the Timeline and exports, not the portfolio, and last until reload.
+// Hides reach the Timeline, exports and All projects, and last after a reload (FEAT-015).
 
 import { after, before, describe, test } from 'node:test';
 import assert from 'node:assert/strict';
@@ -118,7 +118,7 @@ describe('hiding tasks from a project\'s charts', { concurrency: CONCURRENCY },
     assert.doesNotMatch(svg, /data-hide/);
   });
 
-  scenario('hides reach the Timeline, not the portfolio, and end on reload', '#/p/proj/gantt', async (page) => {
+  scenario('hides reach the Timeline and All projects, and last after a reload', '#/p/proj/gantt', async (page) => {
     await page.waitForSelector('.pane-body');
     await hide(page, 'orders');
     await soon(async () => assert.ok(await hiddenSelect(page)));
@@ -133,14 +133,15 @@ describe('hiding tasks from a project\'s charts', { concurrency: CONCURRENCY },
     await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
     await page.waitForSelector('.pane-body');
     await pressText(page, '.seg button', 'All tasks');
-    await soon(async () => assert.ok(await page.$('.pane-body rect[data-task=orders]')));
-    assert.equal(await page.$('.pane-labels [data-task^="hide:"]'), null, 'no eyes on the portfolio');
+    await soon(async () => assert.ok(await page.$('.pane-body rect[data-task=crane]')));
+    assert.equal(await page.$('.pane-body rect[data-task=orders]'), null, 'one list for every chart (D-087)');
 
     await page.reload();
     await page.evaluate(() => { location.hash = '#/p/proj/gantt'; });
     await page.waitForSelector('.pane-body');
-    await soon(async () => assert.ok((await names(page)).includes('orders')));
-    assert.equal(await hiddenSelect(page), null);
+    await soon(async () => assert.ok((await names(page)).includes('crane')));
+    assert.ok(!(await names(page)).includes('orders'), 'kept after a reload (D-090)');
+    assert.ok(await hiddenSelect(page));
   });
 
   scenario('a key-items Timeline cuts a phase whose early task is hidden', '#/p/proj/gantt', async (page) => {
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 81a14df..e1b4d1a 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-015-hide-phases-on-project-charts`
