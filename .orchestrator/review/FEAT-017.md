---
id: FEAT-017
branch: item/FEAT-017-hide-tasks-and-phases-from-key
base: master
made: 2026-12-08 18:16
---

## Commits
7f84633 FEAT-017: hide tasks and phases from Key items, and whole projects from the All projects chart

## Stat
 browser-tests/hide-key-items.test.js        | 202 ++++++++++++++++++++++++++++++++++++++++++++++++
 browser-tests/hide-phases-portfolio.test.js |   4 +-
 dist/project-tracker.html                   |   5 +-
 package.json                                |   2 +-
 public/js/chart/gantt.js                    |  62 +++++++++++++--
 public/js/views/charts.js                   |  63 +++++++++++++++
 public/styles.css                           |   3 +
 7 files changed, 331 insertions(+), 10 deletions(-)

## Diff
```diff
diff --git a/browser-tests/hide-key-items.test.js b/browser-tests/hide-key-items.test.js
new file mode 100644
index 0000000..6e70c5d
--- /dev/null
+++ b/browser-tests/hide-key-items.test.js
@@ -0,0 +1,202 @@
+// Hiding from Key items on All projects (FEAT-017): every task row in Key items has the eye
+// (D-137, D-138), each project's row has a "phases ▾" list to hide or show its phases (D-136)
+// and an eye that hides the whole project with its saved "Hide from All projects" (D-135).
+// The task and phase hides use the one hidden list every chart shares, kept in this browser.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, savedProjects, soon, task } from './helpers.js';
+
+// Key items: gate and launch (milestones), build (on the timeline), tie and ops (the ends
+// of a link between projects). finish ends the project, so it's on its critical path and
+// joins Key items with Critical path: Each project. orders is never a key item.
+const projects = () => [
+  {
+    ...project('proj', [
+      task('phase', { start: '2026-11-30', duration: 1 }),
+      task('orders', { parentId: 'phase', start: '2026-11-30', duration: 10 }),
+      task('gate', { parentId: 'phase', startSet: false, duration: 0, milestone: true, deps: [{ taskId: 'orders', type: 'FS', lag: 0 }] }),
+      task('build', { start: '2026-12-20', duration: 10, onTimeline: true }),
+      task('launch', { start: '2027-01-10', duration: 0, milestone: true }),
+      task('tie', { start: '2026-12-05', duration: 5 }),
+      task('finish', { start: '2027-01-12', duration: 5 }),
+    ]),
+    name: 'CSP V3',
+  },
+  project('other', [task('ops', { start: '2026-12-01', duration: 20, deps: [{ taskId: 'tie', type: 'FS', lag: 0 }] })]),
+];
+
+const names = (page) => page.$$eval('.pane-labels text[data-task]', (els) => els
+  .map((el) => el.getAttribute('data-task')).filter((k) => !k.includes(':')));
+const eyes = (page) => page.$$eval('.pane-labels rect[data-task^="hide:"]', (els) => els.map((el) => el.getAttribute('data-task').slice(5)));
+const hiddenOptions = (page) => page.$$eval('select[data-action=hidden] option', (els) => els.map((el) => el.textContent));
+const projectRows = (page) => page.$$eval('.pane-labels text[data-task^="project:"]', (els) => els.map((el) => el.textContent));
+const phasesMark = (page, id) => page.$eval(`.pane-labels text[data-task="phases:${id}"]`, (el) => `${el.textContent}${el.getAttribute('font-weight') === '700' ? ' (bold)' : ''}`).catch(() => null);
+const press = async (page, key) => {
+  await page.hover('.pane-labels');
+  await page.click(`.pane-labels rect[data-task="${key}"]`);
+};
+const openPhases = async (page, id) => {
+  await page.click(`.pane-labels text[data-task="phases:${id}"]`);
+  await page.waitForSelector('.phase-menu');
+};
+const phaseBoxes = (page) => page.$$eval('.phase-menu input[data-phase]', (els) => els.map((el) => [el.parentElement.textContent, el.checked]));
+const showHidden = '.topbar [name=showHiddenProjects]';
+const goTo = async (page, hash) => {
+  await page.evaluate((h) => { location.hash = h; }, hash);
+  await page.waitForSelector('.pane-body');
+};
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
+describe('hiding from Key items on All projects', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, body, { saving, viewport = { width: 1400, height: 900 } } = {}) => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash: '#/portfolio/gantt', viewport, saving });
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
+  for (const saving of [true, false]) {
+    const mode = saving ? 'server' : 'this browser';
+
+    scenario(`every task row in Key items has the eye; a hidden milestone leaves the project's chart too and lasts after a reload (${mode})`, async (page) => {
+      assert.deepEqual(await names(page), ['gate', 'build', 'launch', 'tie', 'ops']);
+      assert.deepEqual(await eyes(page), ['gate', 'build', 'launch', 'tie', 'ops'], 'milestones, Timeline tasks and linked tasks (D-137)');
+      await pressText(page, '.path-choice button', 'Each project');
+      await soon(async () => assert.ok((await names(page)).includes('finish')));
+      assert.ok((await eyes(page)).includes('finish'), 'a path task has the eye too');
+
+      await press(page, 'hide:launch');
+      await soon(async () => assert.ok(!(await names(page)).includes('launch')));
+      assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › launch']);
+
+      await goTo(page, '#/p/proj/gantt');
+      await soon(async () => assert.ok((await names(page)).includes('build')));
+      assert.ok(!(await names(page)).includes('launch'), 'one hidden list for every chart (D-087)');
+
+      await page.reload();
+      await page.waitForSelector('.pane-body');
+      assert.ok(!(await names(page)).includes('launch'), 'kept after a reload (D-090)');
+      await goTo(page, '#/portfolio/gantt');
+      await soon(async () => assert.ok((await names(page)).includes('build')));
+      assert.ok(!(await names(page)).includes('launch'));
+      await page.select('select[data-action=hidden]', '*');
+      await soon(async () => assert.ok((await names(page)).includes('launch')));
+    }, { saving });
+
+    scenario(`a project's "phases ▾" list hides a phase with its tasks, everywhere, and after a reload (${mode})`, async (page) => {
+      assert.equal(await phasesMark(page, 'proj'), 'phases ▾');
+      assert.equal(await phasesMark(page, 'other'), null, 'a project with no phases has no list');
+      await openPhases(page, 'proj');
+      assert.deepEqual(await phaseBoxes(page), [['phase', true]]);
+      const bar = await page.$eval('.pane-body rect[data-task="project:proj"]', (el) => [el.getAttribute('x'), el.getAttribute('width')]);
+
+      await page.click('.phase-menu input[data-phase=phase]');
+      await soon(async () => assert.ok(!(await names(page)).includes('gate'), 'the phase\'s milestone leaves Key items (D-076)'));
+      assert.deepEqual(await phaseBoxes(page), [['phase', false]], 'the list stays open while you tick');
+      assert.equal(await phasesMark(page, 'proj'), 'phases ▾ (bold)');
+      assert.deepEqual(await hiddenOptions(page), ['1 hidden', 'Show all', 'Show CSP V3 › phase']);
+      assert.deepEqual(await page.$eval('.pane-body rect[data-task="project:proj"]', (el) => [el.getAttribute('x'), el.getAttribute('width')]), bar,
+        'the project bar keeps its real dates (D-088)');
+      await page.keyboard.press('Escape');
+      await soon(async () => assert.equal(await page.$('.phase-menu'), null));
+
+      await pressText(page, '.toolbar [aria-label=Detail] button', 'All tasks');
+      await soon(async () => assert.ok((await names(page)).includes('finish')));
+      for (const id of ['phase', 'orders', 'gate']) assert.ok(!(await names(page)).includes(id), `${id} is hidden in All tasks too`);
+
+      await goTo(page, '#/p/proj/gantt');
+      await soon(async () => assert.ok((await names(page)).includes('build')));
+      for (const id of ['phase', 'orders', 'gate']) assert.ok(!(await names(page)).includes(id), `${id} is hidden on the project's chart`);
+
+      await page.reload();
+      await goTo(page, '#/portfolio/gantt');
+      await soon(async () => assert.equal(await phasesMark(page, 'proj'), 'phases ▾ (bold)'));
+      await openPhases(page, 'proj');
+      assert.deepEqual(await phaseBoxes(page), [['phase', false]], 'kept after a reload');
+      await page.click('.phase-menu input[data-phase=phase]');
+      await soon(async () => assert.ok((await names(page)).includes('gate')));
+      await page.mouse.click(5, 5);
+      await soon(async () => assert.equal(await page.$('.phase-menu'), null), 'a click elsewhere closes the list');
+      assert.equal(await page.$('select[data-action=hidden]'), null);
+    }, { saving });
+
+    scenario(`a project's eye hides it from All projects with its saved setting; Show hidden projects brings it back (${mode})`, async (page) => {
+      assert.deepEqual(await projectRows(page), ['CSP V3', 'other']);
+      await press(page, 'hideproject:proj');
+      await soon(async () => assert.deepEqual(await projectRows(page), ['other']));
+      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'proj').hidden, true), 'saved with the project (D-135)');
+      assert.match(await page.$eval('.topbar label.check', (el) => el.textContent), /Show 1 hidden project/);
+
+      // Gone from the cards, and ticked in its settings.
+      await page.click('.nav-item[href="#/"]');
+      await soon(async () => assert.deepEqual(await page.$$eval('.project-card h2', (els) => els.map((el) => el.textContent)), ['other']));
+      assert.ok(await page.$('.nav-hidden a[href^="#/p/proj/"]'), 'in the sidebar Hidden group');
+      await page.evaluate(() => { location.hash = '#/p/proj/tasks'; });
+      await page.waitForSelector('[aria-label="Project settings"]');
+      await page.click('[aria-label="Project settings"]');
+      await page.waitForSelector('dialog [name=hidden]');
+      assert.equal(await page.$eval('dialog [name=hidden]', (el) => el.checked), true);
+      await page.keyboard.press('Escape');
+      await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+
+      // Show hidden projects: it's back, with its eye struck through to show it again.
+      await goTo(page, '#/portfolio/gantt');
+      await page.click(showHidden);
+      await soon(async () => assert.deepEqual(await projectRows(page), ['CSP V3', 'other']));
+      assert.equal(await page.$('.pane-labels rect[data-task="hideproject:proj"]'), null);
+      await press(page, 'showproject:proj');
+      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'proj').hidden, undefined));
+      await soon(async () => assert.equal(await page.$(showHidden), null));
+      assert.deepEqual(await projectRows(page), ['CSP V3', 'other']);
+      assert.ok(await page.$('.pane-labels rect[data-task="hideproject:proj"]'));
+    }, { saving });
+  }
+
+  scenario('an export from Key items leaves hidden rows out and says how many tasks are hidden', async (page) => {
+    await press(page, 'hide:launch');
+    await soon(async () => assert.ok(!(await names(page)).includes('launch')));
+    await openPhases(page, 'proj');
+    await page.click('.phase-menu input[data-phase=phase]');
+    await soon(async () => assert.ok(!(await names(page)).includes('gate')));
+    await page.keyboard.press('Escape');
+    const svg = await exported(page);
+    assert.match(svg, />4 tasks hidden</, 'the phase, its two tasks and launch (D-122)');
+    for (const name of ['launch', 'gate']) assert.doesNotMatch(svg, new RegExp(`>${name}<`));
+    assert.match(svg, />build</);
+    assert.doesNotMatch(svg, /data-hide/, 'no eyes in an export');
+    assert.doesNotMatch(svg, /phases/, 'no phases list in an export');
+  });
+
+  scenario('on a phone the phases list is a ▾ beside the project\'s eye', async (page) => {
+    assert.equal(await phasesMark(page, 'proj'), '▾');
+    assert.ok(await page.$('.pane-labels rect[data-task="hideproject:proj"]'));
+    await openPhases(page, 'proj');
+    const box = await page.$eval('.phase-menu', (el) => el.getBoundingClientRect().toJSON());
+    assert.ok(box.left >= 0 && box.right <= 390, `the list fits the screen: ${box.left}–${box.right}`);
+  }, { viewport: { width: 390, height: 800 } });
+});
diff --git a/browser-tests/hide-phases-portfolio.test.js b/browser-tests/hide-phases-portfolio.test.js
index e8fa0cb..b0ce33a 100644
--- a/browser-tests/hide-phases-portfolio.test.js
+++ b/browser-tests/hide-phases-portfolio.test.js
@@ -68,10 +68,10 @@ describe('hiding phases on All projects', { concurrency: CONCURRENCY }, () => {
 
   scenario('the eye in All tasks hides a phase with its tasks; the project bar keeps its dates', '#/portfolio/gantt', async (page) => {
     await page.waitForSelector('.pane-body');
-    assert.equal(await page.$('.pane-labels [data-task^="hide:"]'), null, 'Key items has no eye (D-099)');
+    assert.ok(await page.$('.pane-labels [data-task="hide:launch"]'), 'Key items has the eye too (D-138, replacing D-099)');
     await allTasks(page);
     assert.deepEqual(await names(page), ['phase', 'orders', 'gate', 'build', 'launch', 'ops']);
-    assert.equal((await page.$$('.pane-labels [data-task^="hide:"]')).length, 6, 'an eye on every task row, none on project rows');
+    assert.equal((await page.$$('.pane-labels [data-task^="hide:"]')).length, 6, 'a task eye on every task row; project rows have their own (FEAT-017)');
     assert.equal(await page.$('select[data-action=hidden]'), null);
     const bar = await projectBar(page);
 
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 077cb58..4823f78 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -256,6 +256,9 @@ table.grid { width: 100%; border-collapse: collapse; }
 .pane-labels:hover [data-hide] { opacity: 0.55; }
 .pane-labels:hover [data-hide]:hover { opacity: 1; }
 @media (hover: none) { .pane-labels [data-hide] { opacity: 0.55; } }
+/* "phases ▾" on a project's row on All projects (FEAT-017): its list of phases to hide or show. */
+.phase-menu { position: fixed; z-index: 40; display: flex; flex-direction: column; gap: 8px; min-width: 180px; max-width: min(320px, calc(100vw - 16px)); max-height: 60vh; overflow: auto; padding: 10px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; box-shadow: var(--shadow); }
+.phase-menu-head { font-size: 12px; font-weight: 600; color: var(--ink-3); }
 /* A project's phase paths on All projects: shown while its name row is pointed at (D-086). */
 .pane-body [data-paths] { display: none; pointer-events: none; }
 .pane-body [data-paths][data-on] { display: inline; }
@@ -450,7 +453,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-017-hide-tasks-and-phases-from-key`
