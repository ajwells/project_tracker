---
id: FEAT-012
branch: item/FEAT-012-linked-tasks-dependencies-loca
base: master
made: 2026-12-08 08:04
---

## Commits
e108d89 FEAT-012: linked rows sit by their task on a project's Gantt, and can be moved

## Stat
 README.md                         |   1 +
 browser-tests/linked-rows.test.js | 164 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html         |   2 +-
 package.json                      |   2 +-
 public/js/chart/gantt.js          |  71 ++++++++++++++++++++++---
 public/js/ctx.js                  |  24 +++++++++
 public/js/reorder.js              |  17 ++++--
 public/js/views/charts.js         |  90 ++++++++++++++++++++++++++------
 test/linked-rows.test.js          | 115 ++++++++++++++++++++++++++++++++++++++++
 9 files changed, 459 insertions(+), 27 deletions(-)

## Diff
```diff
diff --git a/README.md b/README.md
index 057ceb0..83ded70 100644
--- a/README.md
+++ b/README.md
@@ -77,6 +77,7 @@ Browsers only allow copying images from HTTPS or localhost pages. Over a plain n
 - **Gantt charts**: drag a bar or milestone to move it, or a bar's right edge to resize (mouse only, Esc cancels), and zoom from days to quarters
 - **Holidays and lead/lag on the Gantt chart**: a project's holidays are shaded, with days in a row as one band and a mark in the date header. Each link with a lead or lag is labeled where its arrow reaches the waiting task, such as "+3d", "−2d" or "+7cd" for calendar days. The **Holidays** and **Lead/lag** boxes in the toolbar turn them off, in exports too. Holidays show on a project's own chart, not the portfolio's, since each project has its own
 - **Drag tasks into a new order** on a project's Gantt chart (by the task names) or its Tasks tab. Drop on the top half of a row to go above it, or the bottom half to go below it. The bottom half of an open summary puts the task first inside it. A summary takes its subtasks along. Mouse only, Esc cancels, and not while the task list is filtered. The task panel's move and indent buttons still work everywhere
+- **Other projects' tasks on a project's Gantt** ("Ops › Crane") sit right next to the task they link with: above a task that waits on one, below a task one waits on. Drag one by its name to put it somewhere else on that chart: it stays right below the task you drop it under, wherever that task goes, and only in this browser (nothing about either project changes). A ↺ beside a moved row puts it back. PNG and PowerPoint exports draw the same order
 - **See a date change's effect first**: if changing a date in the task panel or on the Gantt would move other tasks or cause a conflict for one, the change waits for **Apply** or **Cancel**. The panel lists what would change, and the Gantt outlines where tasks would go. A change that affects nothing else saves right away
 - **Timelines** built for slides: milestones above a date band, phases and key tasks below
 - **Cross-project links**: tasks can depend on tasks in other projects. The Links tab shows who is waiting on whom and how much buffer each link has
diff --git a/browser-tests/linked-rows.test.js b/browser-tests/linked-rows.test.js
new file mode 100644
index 0000000..cf9ca0d
--- /dev/null
+++ b/browser-tests/linked-rows.test.js
@@ -0,0 +1,164 @@
+// FEAT-012: other projects' tasks on a project's own Gantt sit right next to the task
+// they link with, can be dragged somewhere else (kept in this browser only), follow the
+// task they were dropped under, go back with ↺, and keep their places in exports.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import {
+  click, CONCURRENCY, launchBrowser, openApp, pause, project, savedProjects, soon, task,
+} from './helpers.js';
+
+const fs = (taskId) => ({ taskId, type: 'FS', lag: 0 });
+// Charlie waits on Ops' Xray; Ops' Yankee waits on Delta.
+const projects = () => [
+  { ...project('proj', [
+    task('a', { name: 'Alpha', start: '2026-12-07', duration: 5 }),
+    task('b', { name: 'Bravo', start: '2026-12-07', duration: 5 }),
+    task('c', { name: 'Charlie', startSet: false, duration: 5, deps: [fs('x')] }),
+    task('d', { name: 'Delta', start: '2026-12-07', duration: 5 }),
+  ]), name: 'Plan' },
+  { ...project('ops', [
+    task('x', { name: 'Xray', start: '2026-12-07', duration: 3 }),
+    task('y', { name: 'Yankee', startSet: false, duration: 3, deps: [fs('d')] }),
+  ]), name: 'Ops' },
+];
+const GANTT = '#/p/proj/gantt';
+
+// The rows on the chart's names, top to bottom, by task id.
+const chartOrder = (page) => page.$$eval('.pane-labels text[data-task]', (els) => els
+  .filter((el) => !el.getAttribute('data-task').includes(':') && el.textContent !== '!')
+  .sort((p, q) => Number(p.getAttribute('y')) - Number(q.getAttribute('y')))
+  .map((el) => el.getAttribute('data-task')));
+const ganttRow = (page, id) => page.$eval(`.pane-labels text[data-task="${id}"]`, (el) => {
+  const b = el.getBoundingClientRect();
+  return { x: b.x + 4, y: b.y + b.height / 2 };
+});
+const drag = async (page, from, to) => {
+  await page.mouse.move(from.x, from.y);
+  await page.mouse.down();
+  await page.mouse.move(from.x, from.y + (to.y > from.y ? 3 : -3), { steps: 2 });
+  await page.mouse.move(to.x, to.y, { steps: 8 });
+  await pause(80);
+  await page.mouse.up();
+};
+// Drops a row on the bottom half of another, which puts it right below that one.
+const dropBelow = async (page, id, target) => {
+  const [first, second] = await chartOrder(page);
+  const rowH = (await ganttRow(page, second)).y - (await ganttRow(page, first)).y;
+  const to = await ganttRow(page, target);
+  await drag(page, await ganttRow(page, id), { x: to.x, y: to.y + rowH * 0.3 });
+};
+const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tracker.linkedRows') || '{}'));
+const outline = async (page) => (await savedProjects(page)).find((p) => p.id === 'proj').tasks.map((t) => t.id);
+const panelOpen = async (page) => !!(await page.$('.drawer'));
+
+const BY_ITSELF = ['a', 'b', 'x', 'c', 'd', 'y'];
+
+for (const [mode, saving] of [['browser storage', undefined], ['server storage', true]]) {
+  describe(`linked rows on a project's Gantt, ${mode}`, { concurrency: CONCURRENCY }, () => {
+    let browser;
+    before(async () => { browser = await launchBrowser(); });
+    after(() => browser?.close());
+
+    const scenario = (name, body) => test(name, async () => {
+      const app = await openApp(browser, { saving, projects: projects(), hash: GANTT, viewport: { width: 1280, height: 1000 } });
+      let problems;
+      try {
+        await app.page.waitForSelector('.pane-labels text[data-task=y]');
+        await body(app.page);
+      } finally {
+        problems = await app.close();
+      }
+      assert.deepEqual(problems, []);
+    });
+
+    scenario('a linked row lands by its task, and its arrow follows it', async (page) => {
+      assert.deepEqual(await chartOrder(page), BY_ITSELF);
+      assert.equal(await page.$('[data-task^="unplace:"]'), null, 'no ↺ on a row in its own place');
+      // The arrow from Delta ends on Yankee's row, wherever that row is.
+      const arrowEnds = async () => {
+        const y = await page.$eval('.pane-labels text[data-task=y]', (el) => Number(el.getAttribute('y')));
+        const ends = await page.$$eval('.pane-body polyline', (els) => els.map((el) => Number(el.getAttribute('points').split(' ').at(-1).split(',')[1])));
+        assert.ok(ends.some((e) => Math.abs(e - y) < 0.5), `an arrow ends at ${y}: ${ends}`);
+      };
+      await arrowEnds();
+      await dropBelow(page, 'y', 'a');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['a', 'y', 'b', 'x', 'c', 'd']));
+      await arrowEnds();
+    });
+
+    scenario('a dragged linked row stays after a reload, and nothing is saved to the projects', async (page) => {
+      const before = JSON.stringify(await savedProjects(page));
+      await dropBelow(page, 'y', 'a');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['a', 'y', 'b', 'x', 'c', 'd']));
+      assert.equal(await panelOpen(page), false, 'the release is not a click');
+      assert.deepEqual(await kept(page), { proj: [{ id: 'y', after: 'a' }] });
+      assert.ok(await page.$('[data-task="unplace:y"]'), 'the moved row has a ↺');
+      await pause(200);
+      assert.equal(JSON.stringify(await savedProjects(page)), before, 'the projects are unchanged');
+      await page.reload({ waitUntil: 'domcontentloaded' });
+      await page.waitForSelector('.pane-labels text[data-task=y]');
+      assert.deepEqual(await chartOrder(page), ['a', 'y', 'b', 'x', 'c', 'd']);
+      // Another project's chart is its own: Ops' Gantt is untouched.
+      await page.goto(page.url().replace(GANTT, '#/p/ops/gantt'));
+      await page.waitForSelector('.pane-labels text[data-task=d]');
+      assert.equal(await page.$('[data-task^="unplace:"]'), null);
+    });
+
+    scenario('reordering your own tasks takes a kept row along with its task', async (page) => {
+      await dropBelow(page, 'y', 'a');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['a', 'y', 'b', 'x', 'c', 'd']));
+      await dropBelow(page, 'a', 'd');
+      await soon(async () => assert.deepEqual(await outline(page), ['b', 'c', 'd', 'a']));
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['b', 'x', 'c', 'd', 'a', 'y']));
+      // Hiding the task it sits under puts it back in its own place.
+      await page.click('[data-task="hide:a"]');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['b', 'x', 'c', 'd', 'y']));
+      assert.equal(await page.$('[data-task="unplace:y"]'), null);
+    });
+
+    scenario('dragging your own task over a linked row drops it by that row\'s task', async (page) => {
+      // Xray's top half belongs to Charlie, the task after it.
+      const x = await ganttRow(page, 'x');
+      await drag(page, await ganttRow(page, 'a'), { x: x.x, y: x.y - 4 });
+      await soon(async () => assert.deepEqual(await outline(page), ['b', 'a', 'c', 'd']));
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['b', 'a', 'x', 'c', 'd', 'y']));
+    });
+
+    scenario('the ↺ puts a moved row back by its task', async (page) => {
+      await dropBelow(page, 'x', 'd');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['a', 'b', 'c', 'd', 'x', 'y']));
+      await page.click('[data-task="unplace:x"]');
+      await soon(async () => assert.deepEqual(await chartOrder(page), BY_ITSELF));
+      assert.deepEqual(await kept(page), {});
+      assert.equal(await panelOpen(page), false, 'the ↺ does not open the task');
+    });
+
+    scenario('the exported Gantt keeps the places, with no ↺', async (page) => {
+      await dropBelow(page, 'y', 'a');
+      await soon(async () => assert.deepEqual(await chartOrder(page), ['a', 'y', 'b', 'x', 'c', 'd']));
+      await page.evaluate(() => {
+        const make = URL.createObjectURL.bind(URL);
+        URL.createObjectURL = (blob) => {
+          window.lastBlob = blob;
+          return make(blob);
+        };
+      });
+      // A real click: the guard against the drop's own click lets only a real press through.
+      await click(page, 'button[data-action=export]');
+      const picture = await soon(async () => {
+        const text = await page.evaluate(() => window.lastBlob?.text());
+        assert.ok(text);
+        return text;
+      });
+      const at = (s) => {
+        const i = picture.indexOf(`>${s}<`);
+        assert.ok(i >= 0, `${s} is in the export`);
+        return i;
+      };
+      const order = ['Alpha', 'Ops › Yankee', 'Bravo', 'Ops › Xray', 'Charlie', 'Delta'].map(at);
+      assert.deepEqual(order, [...order].sort((p, q) => p - q));
+      assert.doesNotMatch(picture, /↺|unplace:/);
+    });
+  });
+}
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 81a14df..ccf6703 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-012-linked-tasks-dependencies-loca`
