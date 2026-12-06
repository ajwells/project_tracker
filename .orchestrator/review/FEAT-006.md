---
id: FEAT-006
branch: item/FEAT-006-phase-paths
base: master
made: 2026-12-03 21:43
---

## Commits
f1f6434 Show each phase's own critical path on a project's Gantt (FEAT-006)

## Stat
 browser-tests/phase-paths.test.js | 130 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html         |   2 +-
 package.json                      |   2 +-
 public/js/chart/core.js           |   3 ++
 public/js/chart/gantt.js          |  53 +++++++++++++++++++-----
 public/js/ctx.js                  |   2 +-
 public/js/export.js               |   1 +
 public/js/views/charts.js         |  15 +++++--
 public/shared/scheduler.js        |  46 +++++++++++++++++----
 test/phase-paths.test.js          | 122 ++++++++++++++++++++++++++++++++++++++++++++++++++++++
 10 files changed, 351 insertions(+), 25 deletions(-)

## Diff
```diff
diff --git a/browser-tests/phase-paths.test.js b/browser-tests/phase-paths.test.js
new file mode 100644
index 0000000..2932e28
--- /dev/null
+++ b/browser-tests/phase-paths.test.js
@@ -0,0 +1,130 @@
+// Each phase's own critical path on a project's Gantt (FEAT-006): the chain driving a
+// phase's finish gets that phase's outline color, project red wins where both apply, a
+// "Phase paths" box (on by default) turns it off, and exports follow the box.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+const PHASE_COLORS = ['#c96a12', '#138a76', '#7a4fc4', '#9a7a0a', '#f0a040', '#3cc9b0', '#b48cf0', '#e0c050'];
+
+// Design ends weeks before Build, so today nothing in it is red. Build ends with the project.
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
+  // Like CSP V3 today: one phase, ending with the project.
+  project('solo', [
+    task('phase1', { duration: 1 }),
+    task('a', { parentId: 'phase1', duration: 5 }),
+    task('b', { parentId: 'phase1', duration: 5, deps: [{ taskId: 'a', type: 'FS', lag: 0 }] }),
+    task('c', { parentId: 'phase1', duration: 2 }),
+  ]),
+];
+
+// The outline of each task's bar (its first, full-height rect).
+const strokes = (page) => page.$$eval('.pane-body rect[data-task]', (els) => {
+  const out = {};
+  for (const el of els) {
+    const id = el.getAttribute('data-task');
+    if (id.includes(':') || id in out || Number(el.getAttribute('height')) < 14) continue;
+    out[id] = el.getAttribute('stroke');
+  }
+  return out;
+});
+const legend = (page) => page.$$eval('.legend span', (els) => els.map((el) => el.textContent));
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
+describe('each phase\'s own critical path on the Gantt', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, body) => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash: '#/p/proj/gantt', viewport: { width: 1400, height: 900 } });
+    let problems;
+    try {
+      await page(app.page);
+    } finally {
+      problems = await app.close();
+    }
+    assert.deepEqual(problems, []);
+    async function page(p) {
+      await p.waitForSelector('.pane-body');
+      await body(p);
+    }
+  });
+
+  scenario('the chain driving an earlier phase gets its color; red wins on the project\'s path', async (page) => {
+    const s = await strokes(page);
+    assert.ok(PHASE_COLORS.includes(s.req), `req is outlined in a phase color, not ${s.req}`);
+    assert.equal(s.draw, s.req, 'Requirements and Drawings share Design\'s color');
+    for (const id of ['quotes', 'order', 'assemble']) assert.ok(s[id] && !PHASE_COLORS.includes(s[id]), `${id} stays project red`);
+    assert.equal(s.order, s.quotes);
+    assert.equal(s.paint, null, 'paint has float');
+    assert.ok((await legend(page)).includes('design path'));
+    assert.ok(!(await legend(page)).includes('build path'), 'Build\'s path is the project\'s, so it has no entry');
+    const tip = await page.$eval('.pane-body rect[data-task="draw"]', (el) => el.getAttribute('data-tip'));
+    assert.match(tip, /Drives design's finish/);
+    const link = await page.$$eval('.pane-body polyline', (els) => els.map((el) => el.getAttribute('stroke')));
+    assert.ok(link.includes(s.req), 'the link from Requirements into Drawings is in Design\'s color');
+  });
+
+  scenario('the Phase paths box turns them off and on, and the legend follows', async (page) => {
+    await pressText(page, 'label.check', 'Phase paths');
+    await soon(async () => assert.equal((await strokes(page)).req, null));
+    assert.ok(!(await legend(page)).includes('design path'));
+    assert.ok(!PHASE_COLORS.includes((await strokes(page)).quotes), 'the critical path is untouched');
+    await pressText(page, 'label.check', 'Phase paths');
+    await soon(async () => assert.ok(PHASE_COLORS.includes((await strokes(page)).req)));
+  });
+
+  scenario('with Critical path off, only phase colors show', async (page) => {
+    await pressText(page, 'label.check', 'Critical path');
+    await soon(async () => assert.equal((await strokes(page)).quotes, null));
+    const s = await strokes(page);
+    assert.ok(PHASE_COLORS.includes(s.req));
+    assert.equal(s.order, null, 'Build\'s chain is the project\'s path, which is off');
+  });
+
+  scenario('exports follow the box, with a legend entry for the phase', async (page) => {
+    const on = await exported(page);
+    assert.match(on, /design path/);
+    assert.ok(PHASE_COLORS.some((c) => on.includes(`stroke="${c}"`)), 'a phase color is drawn');
+    await pressText(page, 'label.check', 'Phase paths');
+    const off = await exported(page);
+    assert.doesNotMatch(off, /design path/);
+    assert.ok(!PHASE_COLORS.some((c) => off.includes(`stroke="${c}"`)));
+  });
+
+  scenario('a plan whose only phase ends with the project looks as it did', async (page) => {
+    await page.evaluate(() => { location.hash = '#/p/solo/gantt'; });
+    await soon(async () => assert.ok('a' in await strokes(page)));
+    const s = await strokes(page);
+    assert.ok(s.a && s.b && !PHASE_COLORS.includes(s.a), 'a and b are red, as today');
+    assert.equal(s.c, null);
+    assert.ok(!(await legend(page)).some((l) => l.endsWith(' path') && l !== 'Critical path'));
+  });
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 295e7b0..e89bf13 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -442,7 +442,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-006-phase-paths`
