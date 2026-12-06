---
id: TASK-008
branch: item/TASK-008-date-window
base: item/TASK-007-hide-tasks
made: 2026-12-03 19:28
---

## Commits
826be9a Pick a From / To date window on a project's charts (TASK-008)

## Stat
 browser-tests/date-window.test.js | 142 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html         |   5 ++-
 package.json                      |   2 +-
 public/js/chart/gantt.js          |  45 ++++++++++++-------
 public/js/chart/timeline.js       |  18 +++++---
 public/js/ctx.js                  |   1 +
 public/js/export.js               |   4 +-
 public/js/views/charts.js         |  82 ++++++++++++++++++++++++++++++---
 public/styles.css                 |   3 ++
 9 files changed, 271 insertions(+), 31 deletions(-)

## Diff
```diff
diff --git a/browser-tests/date-window.test.js b/browser-tests/date-window.test.js
new file mode 100644
index 0000000..a61f8e4
--- /dev/null
+++ b/browser-tests/date-window.test.js
@@ -0,0 +1,142 @@
+// The From / To date window on a project's charts (FEAT-005, TASK-008): it sets the chart's
+// dates exactly at any zoom, Auto when empty. Bars crossing an edge are cut, rows wholly
+// outside stay empty with a tab at that edge, and it reaches the Timeline and exports.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+const projects = () => [
+  project('proj', [
+    task('phase', { start: '2026-11-30', duration: 1 }),
+    task('orders', { parentId: 'phase', start: '2026-11-30', duration: 5 }),
+    task('crane', { parentId: 'phase', start: '2026-12-14', duration: 10 }),
+    task('simo', { parentId: 'phase', start: '2027-01-04', duration: 14 }), // past To, so the phase is cut on the right too
+    task('flight', { start: '2027-01-25', duration: 5 }),
+  ]),
+];
+
+const names = (page) => page.$$eval('.pane-labels text[data-task]', (els) => els
+  .map((el) => el.getAttribute('data-task')).filter((k) => !k.includes(':')));
+const tabs = (page) => page.$$eval('.pane-body text', (els) => els
+  .filter((el) => el.textContent === '‹' || el.textContent === '›').map((el) => `${el.textContent}${el.getAttribute('data-task')}`).sort());
+const setDate = async (page, key, value) => {
+  await page.$eval(`input[data-window=${key}]`, (el, v) => {
+    el.value = v;
+    el.dispatchEvent(new Event('change', { bubbles: true }));
+  }, value);
+};
+// Where the chart's drawing ends, and where a row's tab sits.
+const chartRight = (page) => page.$eval('.pane-body', (svg) => {
+  const [x, , w] = svg.getAttribute('viewBox').split(' ').map(Number);
+  return x + w;
+});
+const tabRect = (page, id) => page.$$eval(`.pane-body rect[data-task="${id}"]`, (els) => els
+  .filter((el) => el.getAttribute('width') === '14').map((el) => Number(el.getAttribute('x'))));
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
+describe('the date window on a project\'s charts', { concurrency: CONCURRENCY }, () => {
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
+  for (const zoom of ['Fit', 'Week']) {
+    scenario(`From and To set the chart's dates exactly; rows outside stay, empty, with a tab (${zoom})`, '#/p/proj/gantt', async (page) => {
+      await page.waitForSelector('.pane-body');
+      await pressText(page, '.seg button', zoom);
+      assert.deepEqual(await tabs(page), [], 'Auto: nothing is cut');
+      assert.equal(await page.$('[data-action=auto-dates]'), null);
+
+      await setDate(page, 'start', '2026-12-10');
+      await setDate(page, 'end', '2027-01-15');
+      await soon(async () => assert.deepEqual(await tabs(page), ['‹orders', '‹phase', '›flight', '›phase', '›simo']));
+      assert.deepEqual(await names(page), ['phase', 'orders', 'crane', 'simo', 'flight'], 'every row keeps its place');
+      if (zoom === 'Fit') {
+        // No padding past To: the tab of the row beyond it sits at the chart's right edge.
+        const [flightTab] = await tabRect(page, 'flight');
+        assert.ok(Math.abs(flightTab + 15 - await chartRight(page)) < 1, 'the chart ends at To');
+      }
+
+      await page.click('[data-action=auto-dates]');
+      await soon(async () => assert.deepEqual(await tabs(page), []));
+      assert.equal(await page.$eval('input[data-window=start]', (el) => el.value), '');
+    });
+  }
+
+  scenario('only From set: To stays Auto, and the export says where it starts', '#/p/proj/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await setDate(page, 'start', '2026-12-10');
+    await soon(async () => assert.deepEqual(await tabs(page), ['‹orders', '‹phase']));
+    assert.match(await exported(page), />From Dec 10, 2026</);
+  });
+
+  scenario('the export names the dates, with hidden tasks, and cuts like the screen', '#/p/proj/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await setDate(page, 'start', '2026-12-10');
+    await setDate(page, 'end', '2027-01-15');
+    await page.hover('.pane-labels');
+    await page.click('.pane-labels [data-task="hide:flight"]');
+    await soon(async () => assert.ok(!(await names(page)).includes('flight')));
+    const svg = await exported(page);
+    assert.match(svg, />1 task hidden · Dec 10.*Jan 15, 2027</);
+    assert.match(svg, />‹</);
+    assert.match(svg, />›</);
+  });
+
+  scenario('From after To is refused, and the window stays as it was', '#/p/proj/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await setDate(page, 'end', '2027-01-15');
+    await soon(async () => assert.deepEqual(await tabs(page), ['›flight', '›phase', '›simo']));
+    await setDate(page, 'start', '2027-02-01');
+    await soon(async () => assert.match(await page.$eval('body', (el) => el.textContent), /From has to be on or before To/));
+    assert.equal(await page.$eval('input[data-window=start]', (el) => el.value), '');
+    assert.deepEqual(await tabs(page), ['›flight', '›phase', '›simo']);
+  });
+
+  scenario('the window follows into the Timeline, and ends on reload', '#/p/proj/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await setDate(page, 'start', '2026-12-10');
+    await setDate(page, 'end', '2027-01-15');
+    await soon(async () => assert.ok(await page.$('[data-action=auto-dates]')));
+
+    await page.evaluate(() => { location.hash = '#/p/proj/timeline'; });
+    await page.waitForSelector('.chart-card svg');
+    await pressText(page, '.seg button', 'All tasks');
+    await soon(async () => assert.ok(await page.$('.chart-card [data-task=crane]')));
+    assert.equal(await page.$('.chart-card [data-task=orders]'), null, 'wholly before From');
+    assert.equal(await page.$('.chart-card [data-task=flight]'), null, 'wholly after To');
+    assert.equal(await page.$eval('input[data-window=start]', (el) => el.value), '2026-12-10');
+
+    await page.reload();
+    await page.evaluate(() => { location.hash = '#/p/proj/gantt'; });
+    await page.waitForSelector('.pane-body');
+    await soon(async () => assert.equal(await page.$eval('input[data-window=start]', (el) => el.value), ''));
+    assert.deepEqual(await tabs(page), []);
+  });
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 60c6874..295e7b0 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -400,6 +400,9 @@ dialog.wide { width: min(1000px, calc(100vw - 24px)); }
 .held-edit-list span { color: var(--ink-2); }
 .held-edit-list .bad, .held-edit-list .bad span { color: var(--bad); }
 .held-edit-actions { display: flex; justify-content: flex-end; gap: 8px; }
+.date-window-group { display: inline-flex; align-items: center; gap: 6px; }
+.date-window { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--ink-2); }
+.date-window input { width: auto; padding-block: 3px; }
 
 </style>
 </head>
@@ -439,7 +442,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff item/TASK-007-hide-tasks...item/TASK-008-date-window`
