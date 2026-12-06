---
id: FEAT-009
branch: item/FEAT-009-milestone-project-labels
base: master
made: 2026-12-04 21:42
---

## Commits
1ba347c Say whose milestone it is on All projects (FEAT-009)
601c11f Merge branch 'master' into item/FEAT-009-milestone-project-labels
3e57cb7 Merge master into FEAT-009 (FEAT-007 and BUG-010)

## Stat
 browser-tests/milestone-labels.test.js | 154 +++++++++++++++++++++++++++++++++++++++++++++++++++++
 dist/project-tracker.html              |   2 +-
 package.json                           |   2 +-
 public/js/chart/gantt.js               |  21 +++++++-
 public/js/chart/timeline.js            |  33 ++++++++----
 public/js/ctx.js                       |   1 +
 public/js/export.js                    |   4 +-
 public/js/views/charts.js              |  16 +++++-
 8 files changed, 216 insertions(+), 17 deletions(-)

## Diff
```diff
diff --git a/browser-tests/milestone-labels.test.js b/browser-tests/milestone-labels.test.js
new file mode 100644
index 0000000..0c61728
--- /dev/null
+++ b/browser-tests/milestone-labels.test.js
@@ -0,0 +1,154 @@
+// Milestones on All projects say whose they are (FEAT-009): their project, and the phase
+// (top-level task) above them if there is one, on a small line in the project's color. On
+// the Timeline it sits between the name and the date; on the Gantt it goes after the date.
+// A "Project labels" box turns it off on both, and exports follow the box. A project's own
+// charts are unchanged.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+// Two projects each with a milestone named "Gate review", and one with no phase above it.
+const projects = () => [
+  { ...project('csp', [
+    task('p1', { name: 'Phase 1', start: '2026-12-01', duration: 1 }),
+    task('work', { parentId: 'p1', start: '2026-12-01', duration: 10 }),
+    task('gateA', { name: 'Gate review', parentId: 'p1', start: '2026-12-18', duration: 0, milestone: true }),
+    task('flight', { name: 'First flight', start: '2027-01-20', duration: 0, milestone: true }),
+  ]), name: 'CSP V3' },
+  { ...project('range', [
+    task('build', { name: 'Build', start: '2026-12-01', duration: 1 }),
+    task('pour', { parentId: 'build', start: '2026-12-02', duration: 8 }),
+    task('gateB', { name: 'Gate review', parentId: 'build', start: '2026-12-22', duration: 0, milestone: true }),
+  ]), name: 'Range upgrade' },
+];
+
+// Every text drawn in an SVG, as plain strings.
+// The Gantt draws its names and its bars in separate SVGs, so read every one.
+const onScreen = (page, selector) => page.$$eval(selector, (svgs) => svgs.flatMap((svg) => [...svg.querySelectorAll('text')].map((el) => el.textContent)));
+const fillOf = (page, selector, s) => page.$eval(selector, (svg, s) => [...svg.querySelectorAll('text')].find((el) => el.textContent === s)?.getAttribute('fill'), s);
+
+// The export preview's SVG, caught as the page makes it.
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
+    return [...svg.querySelectorAll('text')].map((el) => el.textContent);
+  });
+  await page.keyboard.press('Escape');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+  return drawn;
+};
+
+const labelsBox = (page) => page.evaluateHandle(() => [...document.querySelectorAll('.toolbar label.check')]
+  .find((l) => l.textContent.includes('Project labels'))?.querySelector('input') ?? null);
+
+describe('project and phase on milestones in All projects', { concurrency: CONCURRENCY }, () => {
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
+  scenario('the Timeline tells two projects\' "Gate review" apart, in each project\'s color', '#/portfolio/timeline', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-card svg')));
+    const drawn = await onScreen(page, '.chart-card svg');
+    assert.equal(drawn.filter((s) => s === 'Gate review').length, 2);
+    assert.ok(drawn.includes('CSP V3 · Phase 1'), drawn.join(' | '));
+    assert.ok(drawn.includes('Range upgrade · Build'));
+    assert.ok(drawn.includes('CSP V3'), 'a milestone under no phase shows its project only');
+    assert.ok(!drawn.includes('CSP V3 · First flight'));
+    const [a, b] = [await fillOf(page, '.chart-card svg', 'CSP V3 · Phase 1'), await fillOf(page, '.chart-card svg', 'Range upgrade · Build')];
+    assert.ok(a && b && a !== b, `two projects, two colors: ${a} ${b}`);
+  });
+
+  scenario('the line sits between the name and the date, and labels still do not overlap', '#/portfolio/timeline', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-card svg')));
+    const boxes = await page.$eval('.chart-card svg', (svg) => [...svg.querySelectorAll('text')].map((el) => {
+      const r = el.getBBox();
+      return { s: el.textContent, x: r.x, y: r.y, w: r.width, h: r.height };
+    }));
+    const at = (s) => boxes.find((b) => b.s === s);
+    const name = boxes.filter((b) => b.s === 'Gate review').sort((p, q) => p.x - q.x)[0];
+    const where = at('CSP V3 · Phase 1');
+    const date = boxes.find((b) => /Dec 18/.test(b.s));
+    assert.ok(name.y < where.y && where.y < date.y, `name ${name.y}, where ${where.y}, date ${date.y}`);
+    const above = boxes.filter((b) => b.y < date.y + 20 && /Gate review|First flight|·|^CSP V3$|^Dec|^Jan/.test(b.s));
+    for (const p of above) for (const q of above) {
+      if (p === q) continue;
+      const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
+      assert.ok(!overlap, `"${p.s}" overlaps "${q.s}"`);
+    }
+  });
+
+  scenario('the Gantt adds it after a milestone\'s date', '#/portfolio/gantt', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-scroll svg')));
+    const drawn = await onScreen(page, '.chart-scroll svg');
+    assert.ok(drawn.includes('CSP V3 · Phase 1'), drawn.join(' | '));
+    assert.ok(drawn.includes('Range upgrade · Build'));
+    const pos = await page.$$eval('.chart-scroll svg', (svgs) => {
+      const find = (f) => svgs.flatMap((svg) => [...svg.querySelectorAll('text')]).find(f);
+      const where = find((el) => el.textContent === 'CSP V3 · Phase 1');
+      const date = find((el) => /Dec 18/.test(el.textContent) && Math.abs(Number(el.getAttribute('y')) - Number(where.getAttribute('y'))) < 1);
+      return { where: Number(where.getAttribute('x')), date: date ? Number(date.getAttribute('x')) : null };
+    });
+    assert.ok(pos.date !== null && pos.where > pos.date, JSON.stringify(pos));
+  });
+
+  scenario('"Project labels" turns it off on both charts, and on again', '#/portfolio/timeline', async (page) => {
+    await soon(async () => assert.ok(await labelsBox(page).then((b) => b.asElement())));
+    assert.equal(await (await labelsBox(page)).evaluate((el) => el.checked), true, 'on by default');
+    await (await labelsBox(page)).click();
+    await soon(async () => assert.ok(!(await onScreen(page, '.chart-card svg')).includes('CSP V3 · Phase 1')));
+    assert.ok((await onScreen(page, '.chart-card svg')).includes('Gate review'), 'the milestones stay');
+    // One setting: the Gantt follows it until the page reloads.
+    await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
+    await soon(async () => assert.ok(await page.$('.chart-scroll svg')));
+    assert.equal(await (await labelsBox(page)).evaluate((el) => el.checked), false);
+    assert.ok(!(await onScreen(page, '.chart-scroll svg')).includes('CSP V3 · Phase 1'));
+    await (await labelsBox(page)).click();
+    await soon(async () => assert.ok((await onScreen(page, '.chart-scroll svg')).includes('CSP V3 · Phase 1')));
+  });
+
+  scenario('exports follow the box', '#/portfolio/timeline', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-card svg')));
+    assert.ok((await exported(page)).includes('CSP V3 · Phase 1'), 'Timeline export, on');
+    await (await labelsBox(page)).click();
+    await soon(async () => assert.ok(!(await onScreen(page, '.chart-card svg')).includes('CSP V3 · Phase 1')));
+    assert.ok(!(await exported(page)).includes('CSP V3 · Phase 1'), 'Timeline export, off');
+    await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
+    await soon(async () => assert.ok(await page.$('.chart-scroll svg')));
+    await (await labelsBox(page)).click();
+    await soon(async () => assert.ok((await onScreen(page, '.chart-scroll svg')).includes('CSP V3 · Phase 1')));
+    assert.ok((await exported(page)).includes('Range upgrade · Build'), 'Gantt export, on');
+  });
+
+  scenario('a project\'s own Timeline and Gantt are unchanged, with no box', '#/p/csp/timeline', async (page) => {
+    await soon(async () => assert.ok(await page.$('.chart-card svg')));
+    assert.ok(!(await onScreen(page, '.chart-card svg')).some((s) => s.includes('CSP V3 ·')));
+    assert.equal((await labelsBox(page)).asElement(), null);
+    await page.evaluate(() => { location.hash = '#/p/csp/gantt'; });
+    await soon(async () => assert.ok(await page.$('.chart-scroll svg')));
+    assert.ok(!(await onScreen(page, '.chart-scroll svg')).some((s) => s.includes('CSP V3 ·')));
+    assert.equal((await labelsBox(page)).asElement(), null);
+  });
+});
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 86bcfd4..ff4d6d0 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/FEAT-009-milestone-project-labels`
