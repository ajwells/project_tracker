---
id: TASK-009
branch: item/TASK-009-links-on-all-projects
base: master
made: 2026-12-08 08:25
---

## Commits
ec210e3 TASK-009: Links choice on All projects' Gantt

## Stat
 browser-tests/portfolio-links.test.js | 136 ++++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html             |   2 +-
 package.json                          |   2 +-
 public/js/chart/gantt.js              |   8 ++--
 public/js/ctx.js                      |  11 +++++
 public/js/views/charts.js             |  12 ++++-
 6 files changed, 165 insertions(+), 6 deletions(-)

## Diff
```diff
diff --git a/browser-tests/portfolio-links.test.js b/browser-tests/portfolio-links.test.js
new file mode 100644
index 0000000..6b4d15e
--- /dev/null
+++ b/browser-tests/portfolio-links.test.js
@@ -0,0 +1,136 @@
+// Links on All projects (FEAT-014, TASK-009): the Gantt's toolbar has a Links choice (None,
+// Between projects, All) that picks which arrows are drawn, while Detail only picks the
+// rows. It is kept in this browser, exports follow it, and a project's own Gantt has none.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+// Key items: plan and design (on the timeline) and pour (a cross-project link's end).
+// plan → design is a link inside alpha, design → pour a link between projects, and
+// draft → review a link inside alpha between tasks shown only under All tasks.
+const projects = () => [
+  project('alpha', [
+    task('plan', { onTimeline: true }),
+    task('design', { onTimeline: true, deps: [{ taskId: 'plan', type: 'FS', lag: 0 }] }),
+    task('draft'),
+    task('review', { deps: [{ taskId: 'draft', type: 'FS', lag: 0 }] }),
+  ]),
+  project('beta', [
+    task('pour', { deps: [{ taskId: 'design', type: 'FS', lag: 0 }] }),
+  ]),
+];
+
+// The arrows drawn on screen: dashed ones go between projects.
+const arrows = (page) => page.$$eval('.pane-body polyline', (els) => {
+  const dashed = els.filter((el) => el.getAttribute('stroke-dasharray')).length;
+  return { cross: dashed, inside: els.length - dashed };
+});
+const pressed = (page) => page.$eval('.links-choice [aria-pressed=true]', (el) => el.textContent);
+const legend = (page) => page.$eval('.legend', (el) => el.textContent);
+const chooseLinks = (page, text) => pressText(page, '.links-choice button', text);
+const chooseDetail = (page, text) => pressText(page, '.toolbar [aria-label=Detail] button', text);
+
+// The export preview's SVG, caught as the page makes it: its arrows, as on screen.
+const exportedArrows = async (page) => {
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
+    const lines = [...svg.querySelectorAll('polyline')];
+    const dashed = lines.filter((el) => el.getAttribute('stroke-dasharray')).length;
+    return { cross: dashed, inside: lines.length - dashed };
+  });
+  await page.keyboard.press('Escape');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+  return drawn;
+};
+
+describe('Links on All projects', { concurrency: CONCURRENCY }, () => {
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
+  scenario('Between projects is the default: only the link between projects, whatever Detail shows', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    assert.equal(await pressed(page), 'Between projects');
+    assert.deepEqual(await arrows(page), { cross: 1, inside: 0 });
+    assert.ok((await legend(page)).includes('Cross-project link'));
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok(await page.$('.pane-labels text[data-task=review]')));
+    assert.deepEqual(await arrows(page), { cross: 1, inside: 0 }, 'All tasks no longer brings every link');
+  });
+
+  scenario('All draws the links inside projects too, in Key items and in All tasks', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    await chooseLinks(page, 'All');
+    await soon(async () => assert.deepEqual(await arrows(page), { cross: 1, inside: 1 }));
+    assert.equal(await pressed(page), 'All');
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.deepEqual(await arrows(page), { cross: 1, inside: 2 }));
+    assert.equal(await pressed(page), 'All', 'Detail leaves the Links choice alone');
+  });
+
+  scenario('None draws no arrows, and the legend drops the link', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    await chooseLinks(page, 'None');
+    await soon(async () => assert.deepEqual(await arrows(page), { cross: 0, inside: 0 }));
+    assert.ok(!(await legend(page)).includes('Cross-project link'));
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.ok(await page.$('.pane-labels text[data-task=review]')));
+    assert.deepEqual(await arrows(page), { cross: 0, inside: 0 });
+  });
+
+  scenario('the choice is kept in this browser', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    await chooseLinks(page, 'All');
+    await soon(async () => assert.equal(await pressed(page), 'All'));
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await soon(async () => assert.equal(await pressed(page), 'All'));
+    assert.deepEqual(await arrows(page), { cross: 1, inside: 1 });
+    await chooseLinks(page, 'None');
+    await soon(async () => assert.equal(await pressed(page), 'None'));
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await soon(async () => assert.equal(await pressed(page), 'None'));
+    assert.deepEqual(await arrows(page), { cross: 0, inside: 0 });
+  });
+
+  scenario('exports draw the links chosen', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    assert.deepEqual(await exportedArrows(page), { cross: 1, inside: 0 }, 'Between projects');
+    await chooseLinks(page, 'All');
+    await chooseDetail(page, 'All tasks');
+    await soon(async () => assert.deepEqual(await arrows(page), { cross: 1, inside: 2 }));
+    assert.deepEqual(await exportedArrows(page), { cross: 1, inside: 2 }, 'All');
+    await chooseLinks(page, 'None');
+    await soon(async () => assert.deepEqual(await arrows(page), { cross: 0, inside: 0 }));
+    assert.deepEqual(await exportedArrows(page), { cross: 0, inside: 0 }, 'None');
+  });
+
+  scenario('a project\'s own Gantt has no Links choice and keeps its arrows', '#/p/alpha/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.pane-body')));
+    assert.equal(await page.$('.links-choice'), null);
+    const drawn = await arrows(page);
+    assert.equal(drawn.inside, 2, JSON.stringify(drawn));
+  });
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 81a14df..1d59ecd 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/TASK-009-links-on-all-projects`
