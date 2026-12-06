---
id: FEAT-010
branch: item/FEAT-010-ranged-milestones
base: master
made: 2026-12-05 02:05
---

## Commits
5dfee13 Let a milestone last several days (FEAT-010)

## Stat
 browser-tests/ranged-milestones.test.js | 135 +++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html               |   2 +-
 package.json                            |   2 +-
 public/js/chart/gantt.js                |  27 ++++++++---
 public/js/chart/timeline.js             |  39 +++++++++++----
 public/js/util.js                       |  19 ++++++--
 public/js/views/charts.js               |  19 +++++---
 public/js/views/drawer.js               |  14 ++++--
 public/js/views/tasks.js                |   3 +-
 public/shared/scheduler.js              |  16 +++++--
 public/shared/store-core.js             |  30 ++++++++++--
 test/critical-path.test.js              |   6 ++-
 test/ranged-milestones.test.js          | 136 ++++++++++++++++++++++++++++++++++++++++++++++++++++
 13 files changed, 404 insertions(+), 44 deletions(-)

## Diff
```diff
diff --git a/browser-tests/ranged-milestones.test.js b/browser-tests/ranged-milestones.test.js
new file mode 100644
index 0000000..4732dd2
--- /dev/null
+++ b/browser-tests/ranged-milestones.test.js
@@ -0,0 +1,135 @@
+// Milestones that last several days (FEAT-010): an optional Ends date in the task panel,
+// the Tasks list shows their start, end and length, the Gantt draws a diamond at each end
+// joined by a line and labeled "Dec 7 – 9", the Timeline puts the label over a bracket with
+// two diamonds on the band, and exports follow. A milestone with no Ends date is unchanged.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, openTask, project, savedTask, soon, task, type } from './helpers.js';
+
+// Build runs Mon Nov 30 to Fri Dec 4; "Open days" follows it for three days (Dec 7–9).
+// "Gate" is an ordinary one-day milestone.
+const projects = () => [
+  project('range', [
+    task('build', { name: 'Range build', start: '2026-11-30', duration: 5 }),
+    task('open', { name: 'Open days', start: '2026-11-30', startSet: false, duration: 3, milestone: true, deps: [{ taskId: 'build', type: 'FS', lag: 0 }] }),
+    task('gate', { name: 'Gate', start: '2026-12-14', duration: 0, milestone: true }),
+  ]),
+];
+
+const diamonds = (page, selector, id) => page.$$eval(`${selector} polygon[data-task="${id}"]`, (els) => els.filter((el) => !el.getAttribute('data-selected')).length);
+const onScreen = (page, selector) => page.$$eval(selector, (svgs) => svgs.flatMap((svg) => [...svg.querySelectorAll('text')].map((el) => el.textContent)));
+const row = (page, id) => page.$eval(`tr[data-task-row="${id}"]`, (el) => el.textContent);
+
+// The export preview's SVG text, caught as the page makes it.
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
+  const drawn = await page.evaluate(async () => {
+    const text = await window.__made.findLast((b) => b.type.startsWith('image/svg')).text();
+    const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
+    return { texts: [...svg.querySelectorAll('text')].map((el) => el.textContent) };
+  });
+  await page.keyboard.press('Escape');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+  return drawn;
+};
+
+describe('milestones that last several days', { concurrency: CONCURRENCY }, () => {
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
+  scenario('the Tasks list shows its start, end and length; a one-day milestone shows a dash', '#/p/range/tasks', async (page) => {
+    await page.waitForSelector('tr[data-task-row="open"]');
+    const open = await row(page, 'open');
+    assert.match(open, /Dec 7/);
+    assert.match(open, /Dec 9/);
+    assert.match(open, /3d/);
+    assert.match(await row(page, 'gate'), /—/);
+  });
+
+  scenario('the panel\'s Ends date makes a milestone last, and clearing it makes it one day again', '#/p/range/tasks', async (page) => {
+    await page.waitForSelector('tr[data-task-row="gate"]');
+    await openTask(page, 'Gate');
+    assert.equal(await page.$eval('.drawer [name=end]', (el) => el.value), '', 'empty: one day');
+    assert.equal(await page.$('.drawer [name=durationUnit]'), null, 'no Counted in on a one-day milestone');
+    await page.focus('.drawer [name=end]');
+    await type(page, '12162026');
+    await page.keyboard.press('Enter');
+    await soon(async () => assert.equal((await savedTask(page, 'gate')).duration, 3));
+    await soon(async () => assert.match(await row(page, 'gate'), /Dec 16/));
+    await page.waitForSelector('.drawer [name=durationUnit]');
+    assert.equal(await page.$eval('.drawer [name=end]', (el) => el.value), '2026-12-16');
+
+    await page.$eval('.drawer [name=end]', (el) => {
+      el.value = '';
+      el.dispatchEvent(new Event('change', { bubbles: true }));
+    });
+    await soon(async () => assert.equal((await savedTask(page, 'gate')).duration, 0));
+    await soon(async () => assert.match(await row(page, 'gate'), /—/));
+  });
+
+  scenario('when the work before it slips, it moves and keeps its length', '#/p/range/tasks', async (page) => {
+    await page.waitForSelector('tr[data-task-row="build"]');
+    await openTask(page, 'Range build');
+    await page.$eval('.drawer [name=duration]', (el) => {
+      el.value = '7';
+      el.dispatchEvent(new Event('change', { bubbles: true }));
+    });
+    await soon(async () => {
+      const open = await row(page, 'open');
+      assert.match(open, /Dec 9/);
+      assert.match(open, /Dec 11/);
+      assert.match(open, /3d/);
+    });
+  });
+
+  scenario('the Gantt draws a diamond at each end and labels the range', '#/p/range/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-scroll svg')));
+    await soon(async () => assert.equal(await diamonds(page, '.chart-scroll svg', 'open'), 2));
+    assert.equal(await diamonds(page, '.chart-scroll svg', 'gate'), 1, 'a one-day milestone is unchanged');
+    const drawn = await onScreen(page, '.chart-scroll svg');
+    assert.ok(drawn.includes('Dec 7 – 9'), drawn.join(' | '));
+    assert.ok(drawn.includes('Dec 14'));
+    // The two diamonds sit on Dec 7 and Dec 9, joined by a line between them.
+    const xs = await page.$$eval('.chart-scroll svg polygon[data-task="open"]', (els) => els.map((el) => el.getBBox().x + el.getBBox().width / 2).sort((a, b) => a - b));
+    const line = await page.$eval('.chart-scroll svg rect[data-task="open"]', (el) => ({ x: Number(el.getAttribute('x')), w: Number(el.getAttribute('width')) }));
+    assert.ok(Math.abs(line.x - xs[0]) < 1 && Math.abs(line.x + line.w - xs[1]) < 1, JSON.stringify({ xs, line }));
+    assert.ok(xs[1] - xs[0] > 10);
+    const exp = await exported(page);
+    assert.ok(exp.texts.includes('Dec 7 – 9'), 'Gantt export');
+  });
+
+  scenario('the Timeline puts the label over a bracket, with two diamonds on the band', '#/p/range/timeline', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-card svg')));
+    await soon(async () => assert.equal(await diamonds(page, '.chart-card svg', 'open'), 2));
+    assert.equal(await diamonds(page, '.chart-card svg', 'gate'), 1);
+    const drawn = await onScreen(page, '.chart-card svg');
+    assert.ok(drawn.includes('Open days') && drawn.includes('Dec 7 – 9'), drawn.join(' | '));
+    // The bracket: a line with ends turned down, as wide as the range.
+    const bracket = await page.$$eval('.chart-card svg polyline', (els) => els.map((el) => el.getAttribute('points').split(' ').length).filter((n) => n === 4).length);
+    assert.ok(bracket >= 1);
+    const exp = await exported(page);
+    assert.ok(exp.texts.includes('Dec 7 – 9'), 'Timeline export');
+  });
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 6510a37..7bcaf61 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-010-ranged-milestones`
