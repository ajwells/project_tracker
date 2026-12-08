---
id: FEAT-013
branch: item/FEAT-013-quick-link-fs0-on-gantt-chart
base: item/FEAT-012-linked-tasks-dependencies-loca
made: 2026-12-08 08:16
---

## Commits
dd53aef FEAT-013: README line for drag to link
5b6e409 FEAT-013: drag from a bar's dot onto the next task to link them (FS 0)

## Stat
 README.md                        |   1 +
 browser-tests/quick-link.test.js | 200 ++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html        |   5 +-
 package.json                     |   2 +-
 public/js/chart/gantt.js         |   3 +
 public/js/held-edit.js           |  31 ++++++++-
 public/js/link-edits.js          |  31 +++++++++
 public/js/quick-link.js          | 224 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 public/js/views/charts.js        |   3 +
 public/js/views/drawer.js        |  48 ++++++-------
 public/shared/link-check.js      |  66 ++++++++++++++++++
 public/styles.css                |   3 +
 test/link-check.test.js          | 126 +++++++++++++++++++++++++++++++++
 13 files changed, 712 insertions(+), 31 deletions(-)

## Diff
```diff
diff --git a/README.md b/README.md
index 83ded70..5e76a02 100644
--- a/README.md
+++ b/README.md
@@ -78,6 +78,7 @@ Browsers only allow copying images from HTTPS or localhost pages. Over a plain n
 - **Holidays and lead/lag on the Gantt chart**: a project's holidays are shaded, with days in a row as one band and a mark in the date header. Each link with a lead or lag is labeled where its arrow reaches the waiting task, such as "+3d", "−2d" or "+7cd" for calendar days. The **Holidays** and **Lead/lag** boxes in the toolbar turn them off, in exports too. Holidays show on a project's own chart, not the portfolio's, since each project has its own
 - **Drag tasks into a new order** on a project's Gantt chart (by the task names) or its Tasks tab. Drop on the top half of a row to go above it, or the bottom half to go below it. The bottom half of an open summary puts the task first inside it. A summary takes its subtasks along. Mouse only, Esc cancels, and not while the task list is filtered. The task panel's move and indent buttons still work everywhere
 - **Other projects' tasks on a project's Gantt** ("Ops › Crane") sit right next to the task they link with: above a task that waits on one, below a task one waits on. Drag one by its name to put it somewhere else on that chart: it stays right below the task you drop it under, wherever that task goes, and only in this browser (nothing about either project changes). A ↺ beside a moved row puts it back. PNG and PowerPoint exports draw the same order
+- **Drag to link on a Gantt**: point at a bar, milestone or phase and a dot shows just past its right end. Drag it onto the task that follows: only tasks that can take the link light up (not itself, not one already waiting on it, nothing that would make a loop). It makes a finish-to-start link with no lag, on a project's chart, its other projects' rows and All projects. Dropped on a phase, the whole phase waits. If the link would move tasks, the panel shows where they go and waits for **Apply**. A note says what was linked; its **Edit** opens the task's links to change the type or lag. Mouse only, Esc cancels
 - **See a date change's effect first**: if changing a date in the task panel or on the Gantt would move other tasks or cause a conflict for one, the change waits for **Apply** or **Cancel**. The panel lists what would change, and the Gantt outlines where tasks would go. A change that affects nothing else saves right away
 - **Timelines** built for slides: milestones above a date band, phases and key tasks below
 - **Cross-project links**: tasks can depend on tasks in other projects. The Links tab shows who is waiting on whom and how much buffer each link has
diff --git a/browser-tests/quick-link.test.js b/browser-tests/quick-link.test.js
new file mode 100644
index 0000000..9ba9edb
--- /dev/null
+++ b/browser-tests/quick-link.test.js
@@ -0,0 +1,200 @@
+// FEAT-013: drag from the dot past a bar onto the task that follows, to link them finish
+// to start with no lag. Only tasks that can take the link light up. A link that would move
+// tasks waits for Apply, and a short note says what was linked, with Edit.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import {
+  click, CONCURRENCY, launchBrowser, openApp, pause, project, savedTask, soon, task,
+} from './helpers.js';
+
+const fs = (taskId) => ({ taskId, type: 'FS', lag: 0 });
+const projects = () => [
+  { ...project('proj', [
+    task('draw', { name: 'Drawings', start: '2026-12-07', duration: 5 }),
+    // Set by hand well after Drawings, so a link from it moves nothing.
+    task('review', { name: 'Review', start: '2026-12-21', duration: 3, onTimeline: true }),
+    task('permits', { name: 'Permits', startSet: false, duration: 3, deps: [fs('draw')] }),
+    task('phase', { name: 'Phase' }),
+    task('p1', { name: 'Pour', parentId: 'phase', start: '2026-12-21', duration: 3 }),
+    task('p2', { name: 'Cure', parentId: 'phase', start: '2026-12-28', duration: 3 }),
+    task('next', { name: 'Next', start: '2027-01-11', duration: 3 }),
+    // Follows links, so waiting on Drawings moves it, and After with it.
+    task('follow', { name: 'Follow', startSet: false, duration: 3 }),
+    task('after', { name: 'After', startSet: false, duration: 3, deps: [fs('follow')] }),
+  ]), name: 'Plan' },
+  { ...project('ops', [
+    task('crane', { name: 'Crane', start: '2026-12-07', duration: 2, onTimeline: true }),
+    task('yard', { name: 'Yard', startSet: false, duration: 2, deps: [fs('review')] }),
+  ]), name: 'Ops' },
+];
+const GANTT = '#/p/proj/gantt';
+const ALL = '#/portfolio/gantt';
+
+// The middle of a task's bar, and its right end.
+const bar = (page, id) => page.$eval(`.pane-body [data-task="${id}"]`, (el) => {
+  const b = el.getBoundingClientRect();
+  return { x: b.x + b.width / 2, y: b.y + b.height / 2, right: b.right };
+});
+const dots = (page) => page.$$eval('[data-link-dot]', (els) => els.map((el) => el.getAttribute('data-link-dot')));
+// Points at a task's bar, and returns where its dot is.
+const dotOf = async (page, id) => {
+  const b = await bar(page, id);
+  await page.mouse.move(b.x - 2, b.y);
+  await page.mouse.move(b.x, b.y, { steps: 2 });
+  return soon(async () => {
+    const dot = await page.$eval(`[data-link-dot="${id}"] circle:last-child`, (el) => {
+      const r = el.getBoundingClientRect();
+      return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left };
+    });
+    return dot;
+  });
+};
+// Presses the dot and goes to a task's bar, leaving the mouse pressed there.
+const dragOnto = async (page, from, to) => {
+  const dot = await dotOf(page, from);
+  const target = await bar(page, to);
+  await page.mouse.move(dot.x, dot.y, { steps: 2 });
+  await page.mouse.down();
+  await page.mouse.move(dot.x + 10, dot.y + 4, { steps: 2 });
+  await page.mouse.move(target.x, target.y, { steps: 8 });
+  await pause(60);
+};
+const link = async (page, from, to) => {
+  await dragOnto(page, from, to);
+  await page.mouse.up();
+  await pause(100);
+};
+const lit = (page) => page.$$eval('[data-link-target]', (els) => els.map((el) => el.getAttribute('data-link-target')).sort());
+const depsOf = async (page, id) => (await savedTask(page, id)).deps;
+const note = (page) => page.$eval('[data-link-note]', (el) => el.textContent);
+const panelOpen = async (page) => !!(await page.$('.drawer'));
+
+for (const [mode, saving] of [['browser storage', undefined], ['server storage', true]]) {
+  describe(`drag to link on the Gantt, ${mode}`, { concurrency: CONCURRENCY }, () => {
+    let browser;
+    before(async () => { browser = await launchBrowser(); });
+    after(() => browser?.close());
+
+    const scenario = (name, hash, body) => test(name, async () => {
+      const app = await openApp(browser, { saving, projects: projects(), hash, viewport: { width: 1280, height: 1000 } });
+      let problems;
+      try {
+        await app.page.waitForSelector('.pane-body [data-task]');
+        await body(app.page);
+      } finally {
+        problems = await app.close();
+      }
+      assert.deepEqual(problems, []);
+    });
+
+    scenario('the dot shows past the bar pointed at, and only there', GANTT, async (page) => {
+      assert.deepEqual(await dots(page), [], 'none until a bar is pointed at');
+      const dot = await dotOf(page, 'draw');
+      assert.deepEqual(await dots(page), ['draw']);
+      // Past the bar's right end, so a bar's resize edge stays free (BUG-015).
+      assert.ok(dot.left > (await bar(page, 'draw')).right, `${dot.left} past ${(await bar(page, 'draw')).right}`);
+      await dotOf(page, 'review');
+      assert.deepEqual(await dots(page), ['review'], 'it moves to the next bar pointed at');
+      // Far to the right of every bar, there's none.
+      const box = await page.$eval('.pane-body', (el) => el.getBoundingClientRect().toJSON());
+      await page.mouse.move(box.right - 5, (await bar(page, 'review')).y, { steps: 3 });
+      await soon(async () => assert.deepEqual(await dots(page), []));
+      // A phase and another project's row get one too.
+      await dotOf(page, 'phase');
+      await dotOf(page, 'yard');
+    });
+
+    scenario('dragging the dot onto the next task links them, FS 0, with a note', GANTT, async (page) => {
+      await link(page, 'draw', 'review');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'review'), [fs('draw')]));
+      await soon(async () => assert.match(await note(page), /^Linked: Review after Drawings \(FS 0\) · Edit$/));
+      assert.equal(await panelOpen(page), false, 'nothing moved, so no panel');
+      // The arrow is drawn, and the drag's marks are gone.
+      assert.equal(await page.$('[data-link-drag]'), null);
+      // Edit opens the panel at its links.
+      await click(page, '[data-action=edit-link]');
+      await page.waitForSelector('.drawer [data-section=links]');
+      assert.match(await page.$eval('.drawer h2', (el) => el.textContent), /Review/);
+      assert.match(await page.$eval('.drawer [data-section=links]', (el) => el.textContent), /Drawings/);
+      assert.equal(await page.$('[data-link-note]'), null);
+    });
+
+    scenario('onto a phase links the phase, and from a phase the next task waits on all of it', GANTT, async (page) => {
+      await link(page, 'draw', 'phase');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'phase'), [fs('draw')]));
+      await soon(async () => assert.match(await note(page), /Linked: Phase after Drawings/));
+      await link(page, 'phase', 'next');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'next'), [fs('phase')]));
+      await soon(async () => assert.match(await note(page), /Linked: Next after Phase/));
+    });
+
+    scenario('tasks that can\'t take the link don\'t light up, and dropping there does nothing', GANTT, async (page) => {
+      // From Permits: not itself, and not Drawings, which it waits on (a loop).
+      await dragOnto(page, 'permits', 'draw');
+      const fromPermits = await lit(page);
+      assert.ok(!fromPermits.includes('permits') && !fromPermits.includes('draw'), fromPermits.join());
+      assert.ok(fromPermits.includes('review') && fromPermits.includes('phase') && fromPermits.includes('yard'), fromPermits.join());
+      assert.equal(await page.$eval('[data-link-over]', (el) => el.getAttribute('data-link-over')), '', 'Drawings is not a target');
+      await page.mouse.up();
+      // From Drawings: not Permits, which already waits on it; not Pour or Cure via a phase either.
+      await dragOnto(page, 'draw', 'permits');
+      const fromDraw = await lit(page);
+      assert.ok(!fromDraw.includes('permits') && !fromDraw.includes('draw'), fromDraw.join());
+      await page.mouse.up();
+      // Esc abandons a drag over a good target.
+      await dragOnto(page, 'draw', 'review');
+      assert.equal(await page.$eval('[data-link-over]', (el) => el.getAttribute('data-link-over')), 'review');
+      await page.keyboard.press('Escape');
+      await page.mouse.up();
+      await pause(300);
+      assert.deepEqual(await depsOf(page, 'draw'), []);
+      assert.deepEqual(await depsOf(page, 'permits'), [fs('draw')]);
+      assert.deepEqual(await depsOf(page, 'review'), []);
+      assert.equal(await page.$('[data-link-note]'), null);
+      assert.equal(await panelOpen(page), false, 'the release is not a click');
+    });
+
+    scenario('a link that moves tasks waits for Apply, and Cancel leaves it unmade', GANTT, async (page) => {
+      await link(page, 'draw', 'follow');
+      await page.waitForSelector('.drawer .held-edit');
+      assert.match(await page.$eval('.held-edit', (el) => el.textContent), /The link after "Drawings" moves 2 tasks\. Nothing is saved yet\./);
+      assert.deepEqual(await page.$$eval('[data-ghost]', (els) => els.map((el) => el.getAttribute('data-ghost')).sort()), ['after', 'follow']);
+      await click(page, '[data-action=cancel-edit]');
+      await soon(async () => assert.equal(await page.$('.held-edit'), null));
+      await pause(200);
+      assert.deepEqual(await depsOf(page, 'follow'), [], 'Cancel saves nothing');
+      assert.equal(await page.$('[data-ghost]'), null);
+
+      await link(page, 'draw', 'follow');
+      await page.waitForSelector('.drawer .held-edit');
+      await click(page, '[data-action=apply-edit]');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'follow'), [fs('draw')]));
+      await soon(async () => assert.match(await note(page), /^Linked: Follow after Drawings \(FS 0\)/));
+      await soon(async () => assert.equal(await page.$('.held-edit'), null));
+    });
+
+    scenario('from another project\'s row, and onto one, on a project\'s Gantt', GANTT, async (page) => {
+      await link(page, 'draw', 'yard');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'yard'), [fs('review'), fs('draw')]));
+      await soon(async () => assert.match(await note(page), /^Linked: Yard in Ops after Drawings \(FS 0\)/));
+      await link(page, 'yard', 'next');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'next'), [fs('yard')]));
+      await soon(async () => assert.match(await note(page), /^Linked: Next after Yard in Ops \(FS 0\)/));
+    });
+
+    scenario('on All projects, a link into another project is just made, and the note names both', ALL, async (page) => {
+      await link(page, 'crane', 'review');
+      await soon(async () => assert.deepEqual(await depsOf(page, 'review'), [fs('crane')]));
+      await soon(async () => assert.match(await note(page), /^Linked: Review in Plan after Crane in Ops \(FS 0\)/));
+      // Project rows are no tasks: no dot on them.
+      const rollup = await page.$eval('.pane-body [data-task="project:proj"]', (el) => {
+        const b = el.getBoundingClientRect();
+        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
+      });
+      await page.mouse.move(rollup.x, rollup.y, { steps: 3 });
+      await pause(100);
+      assert.deepEqual(await dots(page), []);
+    });
+  });
+}
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index ccf6703..6a0806e 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -343,6 +343,9 @@ dialog.wide { width: min(1000px, calc(100vw - 24px)); }
 #toasts { position: fixed; left: 50%; bottom: calc(76px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 60; display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(520px, calc(100vw - 24px)); pointer-events: none; }
 .toast { padding: 9px 14px; background: var(--ink); color: var(--bg); border-radius: 9px; font-size: 13.5px; box-shadow: var(--shadow); }
 .toast.error { background: var(--bad); color: #fff; }
+/* After a link is dragged on the Gantt (FEAT-013): its Edit button can be clicked. */
+.toast.link-note { pointer-events: auto; }
+.link-note-edit { background: none; border: 0; padding: 0; color: inherit; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
 .boot-error { padding: 40px; text-align: center; }
 
 /* ---- Phones and small tablets ---- */
@@ -443,7 +446,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff item/FEAT-012-linked-tasks-dependencies-loca...item/FEAT-013-quick-link-fs0-on-gantt-chart`
