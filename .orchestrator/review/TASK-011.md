---
id: TASK-011
branch: item/TASK-011-what-drives-a-target-waits-for
base: master
made: 2026-12-08 17:58
---

## Commits
909a310 Session log: what drives a target (TASK-011)
325a36d TASK-011: what drives a target on All projects and a project's chart
f3aad82 TASK-011: spare days to a chosen target in the scheduler, with logic tests

## Stat
 browser-tests/portfolio-drives.test.js | 237 ++++++++++++++++++++++++++++++++++++
 browser-tests/portfolio-paths.test.js  |   7 +-
 dist/project-tracker.html              |   2 +-
 docs/session-log.md                    |  10 ++
 package.json                           |   2 +-
 public/js/chart/core.js                |   3 +
 public/js/chart/gantt.js               | 116 ++++++++++++++----
 public/js/ctx.js                       |  49 +++++++-
 public/js/drives.js                    |  53 ++++++++
 public/js/export.js                    |   1 +
 public/js/views/charts.js              | 113 +++++++++++++++--
 public/js/views/drawer.js              |  16 ++-
 public/shared/scheduler.js             |  75 +++++++++++-
 test/drives.test.js                    | 352 +++++++++++++++++++++++++++++++++++++++++++++++++++++
 14 files changed, 986 insertions(+), 50 deletions(-)

## Diff
```diff
diff --git a/browser-tests/portfolio-drives.test.js b/browser-tests/portfolio-drives.test.js
new file mode 100644
index 0000000..42c1787
--- /dev/null
+++ b/browser-tests/portfolio-drives.test.js
@@ -0,0 +1,237 @@
+// What drives a target (FEAT-014, TASK-011): Whole portfolio on All projects' Gantt shows
+// what drives a task or phase you pick, in the toolbar or with "Show what drives this":
+// its path in red, "Nd spare" beside tasks that could move it later, the rest faded.
+// A project's own chart has the same picker, through its own tasks and its linked rows.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task, toastText } from './helpers.js';
+
+const REDS = ['#c22f2e', '#f08584'];
+const RED = REDS[0];
+const isRed = (color) => REDS.includes(color);
+
+// Go-live in ops waits on drawings (design) → review (build), on permit and on specs.
+// Nov 2 2026 is a Monday: drawings Nov 2–13, review Nov 16–27, so Go-live is Nov 27.
+// permit (Nov 2–6) has 15 working days spare, specs (Nov 2–4) 17. unrelated and late
+// can't move it. ops' prep phase: p1 → p2.
+const projects = () => [
+  project('design', [
+    task('drawings', { duration: 10 }),
+    task('specs', { duration: 3 }),
+  ]),
+  project('build', [
+    task('review', { duration: 10, startSet: false, deps: [{ taskId: 'drawings', type: 'FS', lag: 0 }] }),
+    task('unrelated', { duration: 40 }),
+  ]),
+  project('ops', [
+    task('permit', { duration: 5 }),
+    task('golive', {
+      milestone: true, duration: 0, startSet: false,
+      deps: [{ taskId: 'review', type: 'FS', lag: 0 }, { taskId: 'permit', type: 'FS', lag: 0 }, { taskId: 'specs', type: 'FS', lag: 0 }],
+    }),
+    task('late', { duration: 20, startSet: false, deps: [{ taskId: 'golive', type: 'FS', lag: 0 }] }),
+    task('prep', { duration: 1 }),
+    task('p1', { parentId: 'prep', duration: 5 }),
+    task('p2', { parentId: 'prep', duration: 5, startSet: false, deps: [{ taskId: 'p1', type: 'FS', lag: 0 }] }),
+  ]),
+];
+
+// The task rows listed, in order.
+const listed = (page) => page.$$eval('.pane-labels text[data-task]', (els) => [...new Set(els
+  .map((el) => el.getAttribute('data-task')).filter((id) => !id.includes(':')))]);
+// Each task's bar or milestone outline.
+const strokes = (page) => page.$$eval('.pane-body rect[data-task], .pane-body polygon[data-task]', (els) => {
+  const out = {};
+  for (const el of els) {
+    const id = el.getAttribute('data-task');
+    if (id.includes(':') || id in out || (el.tagName === 'rect' && Number(el.getAttribute('height')) < 14)) continue;
+    out[id] = el.getAttribute('stroke');
+  }
+  return out;
+});
+// "Nd spare" labels, by task.
+const spares = (page) => page.$$eval('.pane-body text[data-task]', (els) => Object.fromEntries(els
+  .filter((el) => el.textContent.endsWith(' spare')).map((el) => [el.getAttribute('data-task'), el.textContent])));
+// The fill of each task's name in the label column: faded names are lighter.
+const nameFill = (page, id) => page.$eval(`.pane-labels text[data-task="${id}"]:not([data-conflict])`, (el) => el.getAttribute('fill'));
+const legend = (page) => page.$$eval('.legend span', (els) => els.map((el) => el.textContent));
+const pressed = (page) => page.$eval('.path-choice [aria-pressed=true]', (el) => el.textContent);
+const choosePath = (page, text) => pressText(page, '.path-choice button', text);
+const chooseDetail = (page, text) => pressText(page, '.toolbar [aria-label=Detail] button', text);
+const pickTarget = async (page, text) => {
+  await page.click('[data-action=target]', { clickCount: 3 });
+  await page.keyboard.type(text, { delay: 20 });
+  await page.keyboard.press('Enter');
+};
+const targetValue = (page) => page.$eval('[data-action=target]', (el) => el.value);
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
+describe('What drives a target', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, body, hash = '#/portfolio/gantt', saving = undefined) => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash, saving, viewport: { width: 1500, height: 900 } });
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
+  scenario('Whole portfolio can be picked, and lists milestones first in its picker', async (page) => {
+    const whole = await page.$eval('.path-choice [data-path=portfolio]', (el) => el.disabled);
+    assert.equal(whole, false);
+    assert.equal(await page.$('[data-action=target]'), null, 'no picker until Whole portfolio is on');
+    await choosePath(page, 'Whole portfolio');
+    await soon(async () => assert.equal(await pressed(page), 'Whole portfolio'));
+    await page.waitForSelector('[data-action=target]');
+    const options = await page.$$eval('#target-options option', (els) => els.map((el) => el.value));
+    assert.equal(options[0], 'ops › golive', 'the milestone comes first');
+    assert.ok(options.includes('ops › prep') && options.includes('design › drawings'), 'with every task and phase after');
+    // No target yet: nothing red, Key items as before.
+    assert.ok(!Object.values(await strokes(page)).some(isRed));
+    // A name that isn't there says so, and picks nothing.
+    await pickTarget(page, 'nothing like it');
+    await soon(async () => assert.match(await toastText(page), /No task or phase here is called "nothing like it"/));
+    assert.equal(await targetValue(page), '');
+  });
+
+  scenario('typing a name picks the target: its path red, spare days, the rest faded', async (page) => {
+    await choosePath(page, 'Whole portfolio');
+    await page.waitForSelector('[data-action=target]');
+    await pickTarget(page, 'golive');
+    await soon(async () => assert.equal(await targetValue(page), 'ops › golive'));
+    // Key items: the path joins it (D-073), with the target.
+    await soon(async () => assert.deepEqual(await listed(page), ['drawings', 'specs', 'review', 'golive']));
+    const s = await strokes(page);
+    for (const id of ['drawings', 'review', 'golive']) assert.ok(isRed(s[id]), `${id} drives Go-live`);
+    assert.ok(!isRed(s.specs), 'specs has spare days');
+    assert.deepEqual(await spares(page), { specs: '17d spare' });
+    assert.ok((await legend(page)).includes('Drives golive'));
+    assert.ok(!(await legend(page)).includes('Critical path'));
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('unrelated')));
+    assert.deepEqual(await spares(page), { specs: '17d spare', permit: '15d spare' });
+    const normal = await nameFill(page, 'permit');
+    assert.notEqual(await nameFill(page, 'unrelated'), normal, 'unrelated is faded');
+    assert.notEqual(await nameFill(page, 'late'), normal, 'late comes after Go-live, so it is faded');
+    assert.equal(await nameFill(page, 'review'), normal);
+    const legendNow = await legend(page);
+    assert.ok(legendNow.some((l) => l.includes('could move it later')) && legendNow.includes("Faded: can't move it"));
+    // The tooltip says how far, and how to pick another.
+    const tip = await page.$eval('.pane-body rect[data-task=permit]', (el) => el.getAttribute('data-tip'));
+    assert.match(tip, /15 days spare before it moves golive's finish/);
+    assert.match(tip, /Shift-click to show what drives this instead/);
+  });
+
+  scenario('a phase as the target, and the pick is kept in this browser', async (page) => {
+    await choosePath(page, 'Whole portfolio');
+    await page.waitForSelector('[data-action=target]');
+    await pickTarget(page, 'prep');
+    await soon(async () => assert.equal(await targetValue(page), 'ops › prep'));
+    // The phase and its path join Key items.
+    await soon(async () => assert.deepEqual((await listed(page)).filter((id) => id.startsWith('p') && id !== 'permit'), ['prep', 'p1', 'p2']));
+    const s = await strokes(page);
+    assert.ok(isRed(s.p1) && isRed(s.p2), 'p1 and p2 drive the phase');
+    assert.ok((await legend(page)).includes('Drives prep'));
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await page.waitForSelector('[data-action=target]');
+    assert.equal(await pressed(page), 'Whole portfolio');
+    assert.equal(await targetValue(page), 'ops › prep');
+    assert.ok(isRed((await strokes(page)).p2));
+    // The × stops showing it.
+    await page.click('[data-action=clear-target]');
+    await soon(async () => assert.equal(await targetValue(page), ''));
+    assert.ok(!Object.values(await strokes(page)).some(isRed));
+    assert.ok(!(await legend(page)).includes('Drives prep'));
+  });
+
+  scenario('"Show what drives this" in the panel, and shift-click on a task', async (page) => {
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok((await listed(page)).includes('review')));
+    await page.click('.pane-labels text[data-task=review]');
+    await page.waitForSelector('.drawer [data-action=drives]');
+    assert.equal(await page.$eval('.drawer [data-action=drives]', (el) => el.textContent), 'Show what drives this');
+    await page.click('.drawer [data-action=drives]');
+    await soon(async () => assert.equal(await pressed(page), 'Whole portfolio'));
+    await soon(async () => assert.equal(await targetValue(page), 'build › review'));
+    const s = await strokes(page);
+    assert.ok(isRed(s.drawings) && isRed(s.review));
+    assert.ok(!isRed(s.golive), 'Go-live comes after review');
+    await soon(async () => assert.equal(await page.$eval('.drawer [data-action=drives]', (el) => el.textContent), 'Stop showing what drives this'));
+    // Shift-click another task's name.
+    await page.keyboard.down('Shift');
+    await page.click('.pane-labels text[data-task=p2]');
+    await page.keyboard.up('Shift');
+    await soon(async () => assert.equal(await targetValue(page), 'ops › p2'));
+    assert.ok(isRed((await strokes(page)).p1));
+    assert.ok(!isRed((await strokes(page)).review));
+  });
+
+  scenario('exports draw the path, the spare days and the faded tasks', async (page) => {
+    await choosePath(page, 'Whole portfolio');
+    await page.waitForSelector('[data-action=target]');
+    await chooseDetail(page, 'All tasks');
+    await pickTarget(page, 'golive');
+    await soon(async () => assert.ok(isRed((await strokes(page)).review)));
+    const svg = await exported(page);
+    assert.ok(svg.includes(`stroke="${RED}"`));
+    assert.match(svg, /Drives golive/);
+    assert.match(svg, />15d spare</);
+    assert.match(svg, /Faded: can't move it/);
+  });
+
+  scenario('with the server saving the data, the panel\'s button opens Whole portfolio on it', async (page) => {
+    await page.click('.pane-labels text[data-task=golive]');
+    await page.waitForSelector('.drawer [data-action=drives]');
+    await page.click('.drawer [data-action=drives]');
+    await soon(async () => assert.equal(await targetValue(page), 'ops › golive'));
+    assert.ok(isRed((await strokes(page)).review));
+  }, '#/portfolio/gantt', true);
+
+  scenario('a project\'s own chart: its own tasks and the linked rows on it', async (page) => {
+    await page.waitForSelector('[data-action=target]');
+    assert.equal(await targetValue(page), '');
+    assert.equal(await page.$('.path-choice'), null);
+    assert.ok((await legend(page)).includes('prep path'));
+    await pickTarget(page, 'golive');
+    await soon(async () => assert.equal(await targetValue(page), 'golive'));
+    const s = await strokes(page);
+    // review is a linked row, and drives Go-live; drawings isn't on this chart.
+    assert.ok(isRed(s.review) && isRed(s.golive));
+    assert.deepEqual(await spares(page), { permit: '15d spare', specs: '17d spare' });
+    assert.notEqual(await nameFill(page, 'late'), await nameFill(page, 'permit'), 'late is faded');
+    assert.ok((await legend(page)).includes('Drives golive'));
+    assert.ok(!(await legend(page)).includes('prep path'), 'the target\'s path takes the place of the phase paths');
+    assert.equal((await strokes(page)).p1, null);
+    // Kept for this project, in this browser; not on All projects.
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await page.waitForSelector('[data-action=target]');
+    assert.equal(await targetValue(page), 'golive');
+    await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
+    await soon(async () => assert.equal(await pressed(page), 'Off'));
+    assert.ok(!Object.values(await strokes(page)).some(isRed));
+  }, '#/p/ops/gantt');
+});
diff --git a/browser-tests/portfolio-paths.test.js b/browser-tests/portfolio-paths.test.js
index a879a0a..9117d30 100644
--- a/browser-tests/portfolio-paths.test.js
+++ b/browser-tests/portfolio-paths.test.js
@@ -2,7 +2,7 @@
 // path control (Off · Each project · Whole portfolio). Each project draws every project's
 // own path, and its tasks join Key items. Pointing at a project's name row shows its phase
 // paths; its "paths" mark keeps them on, and exports show the kept ones. Whole portfolio
-// (what drives a target) comes with TASK-011, so it can't be picked yet.
+// (what drives a target, TASK-011) is tested in portfolio-drives.test.js.
 
 import { after, before, describe, test } from 'node:test';
 import assert from 'node:assert/strict';
@@ -96,12 +96,11 @@ describe('Critical paths on All projects', { concurrency: CONCURRENCY }, () => {
     assert.deepEqual(problems, []);
   });
 
-  scenario('Off is the default: no red, Key items as before, Whole portfolio not yet pickable', async (page) => {
+  scenario('Off is the default: no red, Key items as before', async (page) => {
     assert.equal(await pressed(page), 'Off');
     assert.deepEqual(await listed(page), []);
     assert.ok(!(await legend(page)).includes('Critical path'));
-    const whole = await page.$eval('.path-choice [data-path=portfolio]', (el) => ({ text: el.textContent, disabled: el.disabled }));
-    assert.deepEqual(whole, { text: 'Whole portfolio', disabled: true });
+    assert.equal(await page.$eval('.path-choice [data-path=portfolio]', (el) => el.textContent), 'Whole portfolio');
     await chooseDetail(page, 'All tasks');
     await soon(async () => assert.ok((await listed(page)).includes('order')));
     assert.ok(!Object.values(await strokes(page)).some(isRed));
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 1918cd5..077cb58 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -450,7 +450,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/TASK-011-what-drives-a-target-waits-for`
