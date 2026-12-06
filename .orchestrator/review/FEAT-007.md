---
id: FEAT-007
branch: item/FEAT-007-timeline-sub-tasks-should-be-o
base: master
made: 2026-12-04 21:24
---

## Commits
285da18 Group the Timeline by phase (FEAT-007)

## Stat
 browser-tests/timeline-groups.test.js | 200 ++++++++++++++++++++++++++++++++++++++++++++++++++++++
 package.json                          |   2 +-
 public/js/chart/timeline.js           | 184 ++++++++++++++++++++++++++++++++-----------------
 test/timeline-groups.test.js          | 124 +++++++++++++++++++++++++++++++++
 4 files changed, 448 insertions(+), 62 deletions(-)

## Diff
```diff
diff --git a/browser-tests/timeline-groups.test.js b/browser-tests/timeline-groups.test.js
new file mode 100644
index 0000000..edf72a2
--- /dev/null
+++ b/browser-tests/timeline-groups.test.js
@@ -0,0 +1,200 @@
+// The Timeline grouped by phase (FEAT-007): below the band each phase is a group in
+// task-list order, its own bar first and its tasks packed by date under it, with a faint
+// line before the next. Tasks under no phase share "Other" at the end. All tasks names each
+// phase instead of drawing its bar; All projects goes project by project. A group with
+// nothing to show is left out with its line, and exports draw the same thing.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';
+
+// Design comes first in the task list. Build's "prep" starts before anything in Design, so
+// packed by date alone it would sit at the top.
+const projects = () => [
+  project('alpha', [
+    task('Design', { start: '2026-12-01', duration: 1 }),
+    task('req', { parentId: 'Design', start: '2026-12-02', duration: 5, onTimeline: true }),
+    task('draw', { parentId: 'Design', start: '2026-12-09', duration: 8 }),
+    task('gate', { parentId: 'Design', start: '2026-12-21', duration: 0, milestone: true }),
+    task('Build', { start: '2026-11-25', duration: 1 }),
+    task('prep', { parentId: 'Build', start: '2026-11-25', duration: 3, onTimeline: true }),
+    task('order', { parentId: 'Build', start: '2026-12-28', duration: 10, onTimeline: true }),
+    task('assemble', { parentId: 'Build', start: '2027-01-12', duration: 10 }),
+    task('survey', { start: '2026-11-23', duration: 2, onTimeline: true }),
+  ]),
+  // Like CSP V3: one phase, then a loose task after it.
+  project('solo', [
+    task('phase1', { name: 'Phase 1', start: '2026-11-30', duration: 1 }),
+    task('orders', { parentId: 'phase1', start: '2026-11-30', duration: 10 }),
+    task('crane', { parentId: 'phase1', start: '2026-12-16', duration: 10 }),
+    task('flight', { start: '2027-01-20', duration: 8, onTimeline: true }),
+  ]),
+];
+
+// What the Timeline draws below the band, read from an SVG: each task bar's top, the names
+// starting groups (text with no task, not on a bar), and the dividers' heights.
+const readTimeline = (svg) => {
+  const bars = {};
+  for (const el of svg.querySelectorAll('rect[data-task]')) {
+    const id = el.getAttribute('data-task');
+    if (!(id in bars) && Number(el.getAttribute('height')) >= 20) bars[id] = Number(el.getAttribute('y'));
+  }
+  const band = Math.max(...[...svg.querySelectorAll('rect')].filter((el) => Number(el.getAttribute('height')) === 30).map((el) => Number(el.getAttribute('y'))));
+  const labels = [...svg.querySelectorAll('text')]
+    .filter((el) => !el.hasAttribute('data-task') && Number(el.getAttribute('y')) > band + 30)
+    .map((el) => ({ s: el.textContent, y: Number(el.getAttribute('y')) }));
+  const lines = [...svg.querySelectorAll('line')]
+    .filter((el) => el.getAttribute('y1') === el.getAttribute('y2'))
+    .map((el) => Number(el.getAttribute('y1')));
+  return { bars, labels, lines };
+};
+const onScreen = (page) => page.$eval('.chart-card svg', readTimeline);
+const label = (drawn, s) => drawn.labels.find((l) => l.s === s)?.y;
+const names = (drawn) => drawn.labels.map((l) => l.s).filter((s) => !/^(Today|Milestones shown above|Nothing to show)$/.test(s));
+
+const setDate = async (page, key, value) => {
+  await page.$eval(`input[data-window=${key}]`, (el, v) => {
+    el.value = v;
+    el.dispatchEvent(new Event('change', { bubbles: true }));
+  }, value);
+};
+const hide = async (page, id) => {
+  await page.hover('.pane-labels');
+  await page.click(`.pane-labels [data-task="hide:${id}"]`);
+};
+// The export preview's SVG, caught as the page makes it, and read the same way.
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
+  // Set into the page out of sight, so it can be read like the one on screen.
+  await page.evaluate(async () => {
+    const text = await window.__made.findLast((b) => b.type.startsWith('image/svg')).text();
+    const holder = document.createElement('div');
+    holder.id = 'exported';
+    holder.hidden = true;
+    holder.append(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement);
+    document.body.append(holder);
+  });
+  const drawn = await page.$eval('#exported svg', readTimeline);
+  await page.keyboard.press('Escape');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+  return drawn;
+};
+
+describe('the Timeline grouped by phase', { concurrency: CONCURRENCY }, () => {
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
+  const allTasks = async (page) => {
+    await pressText(page, '.seg button', 'All tasks');
+    await soon(async () => assert.ok(await page.$('.chart-card [data-task=draw]')));
+  };
+
+  scenario('key items: each phase in task-list order, its bar first, Other at the end', '#/p/alpha/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    const { bars: y, lines, labels } = await onScreen(page);
+    assert.equal(lines.length, 2, 'a line before Build and one before Other');
+    assert.ok(y.Design < y.req && y.req < lines[0], 'Design first: its bar, then its task');
+    assert.ok(lines[0] < y.Build && y.Build < y.prep && y.prep < lines[1], 'then Build, though prep starts before Design');
+    assert.equal(y.prep, y.order, 'a phase\'s tasks share rows by date');
+    assert.ok(lines[1] < y.survey, 'the loose task is last');
+    assert.deepEqual(labels.map((l) => l.s).filter((s) => s === 'Other'), ['Other']);
+    assert.ok(lines[1] < label({ labels }, 'Other') && label({ labels }, 'Other') < y.survey);
+    assert.equal(y.gate, undefined, 'the milestone stays above the band');
+    assert.ok(await page.$('.chart-card polygon[data-task=gate]'));
+  });
+
+  scenario('all tasks: a small phase name starts each group instead of its bar', '#/p/alpha/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    await allTasks(page);
+    const drawn = await onScreen(page);
+    assert.deepEqual(names(drawn), ['Design', 'Build', 'Other']);
+    const { bars: y, lines } = drawn;
+    assert.equal(y.Design, undefined);
+    assert.ok(label(drawn, 'Design') < y.req && y.draw < lines[0], 'Design\'s tasks under its name, above the line');
+    assert.ok(lines[0] < label(drawn, 'Build') && label(drawn, 'Build') < y.prep, 'prep is in Build, below Design');
+    assert.ok(y.assemble < lines[1] && lines[1] < y.survey);
+  });
+
+  scenario('a one-phase plan like CSP V3: the phase, then Other', '#/p/solo/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    let drawn = await onScreen(page);
+    assert.equal(drawn.lines.length, 1);
+    assert.ok(drawn.bars.phase1 < drawn.lines[0] && drawn.lines[0] < drawn.bars.flight);
+    assert.deepEqual(names(drawn), ['Other']);
+    await pressText(page, '.seg button', 'All tasks');
+    await soon(async () => assert.ok(await page.$('.chart-card [data-task=crane]')));
+    drawn = await onScreen(page);
+    assert.deepEqual(names(drawn), ['Phase 1', 'Other']);
+    assert.equal(drawn.bars.orders, drawn.bars.crane, 'packed by date in shared rows');
+    assert.ok(drawn.bars.crane < drawn.lines[0] && drawn.lines[0] < drawn.bars.flight);
+  });
+
+  scenario('All projects: each project, then its phases in task-list order', '#/portfolio/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    await allTasks(page);
+    const drawn = await onScreen(page);
+    // The legend under the chart repeats the project names; only the groups count here.
+    const groups = names(drawn).slice(0, 7);
+    assert.deepEqual(groups, ['alpha', 'Design', 'Build', 'Other', 'solo', 'Phase 1', 'Other']);
+    const y = drawn.bars;
+    assert.ok(y.survey < y.orders, 'solo follows alpha, though its tasks start earlier than some of alpha\'s');
+    assert.ok(label(drawn, 'Build') < y.prep && y.draw < label(drawn, 'Build'));
+  });
+
+  scenario('a hidden phase is left out with its line', '#/p/alpha/gantt', async (page) => {
+    await page.waitForSelector('.pane-body');
+    await hide(page, 'Build');
+    await soon(async () => assert.ok(await page.$('select[data-action=hidden]')));
+    await page.evaluate(() => { location.hash = '#/p/alpha/timeline'; });
+    await page.waitForSelector('.chart-card svg');
+    await allTasks(page);
+    const drawn = await onScreen(page);
+    assert.deepEqual(names(drawn), ['Design', 'Other']);
+    assert.equal(drawn.lines.length, 1);
+    assert.equal(drawn.bars.prep, undefined);
+  });
+
+  scenario('a date window leaves out a phase with nothing inside it', '#/p/alpha/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    await allTasks(page);
+    // Dec 1 - Dec 20: Design's tasks are in it; Build's prep ends Nov 27, its others start later.
+    await setDate(page, 'start', '2026-12-01');
+    await setDate(page, 'end', '2026-12-20');
+    await soon(async () => assert.deepEqual(names(await onScreen(page)), ['Design']));
+    const drawn = await onScreen(page);
+    assert.equal(drawn.lines.length, 0, 'no line left over');
+    assert.equal(drawn.bars.prep, undefined);
+    assert.equal(drawn.bars.survey, undefined);
+  });
+
+  scenario('the export draws the same groups', '#/p/alpha/timeline', async (page) => {
+    await page.waitForSelector('.chart-card svg');
+    await allTasks(page);
+    const drawn = await exported(page);
+    // Exports carry no task ids, so read the group names and lines.
+    const groups = drawn.labels.filter((l) => ['Design', 'Build', 'Other'].includes(l.s));
+    assert.deepEqual(groups.map((l) => l.s), ['Design', 'Build', 'Other']);
+    assert.equal(drawn.lines.length, 2);
+    assert.ok(groups[0].y < drawn.lines[0] && drawn.lines[0] < groups[1].y && groups[1].y < drawn.lines[1] && drawn.lines[1] < groups[2].y);
+  });
+});
diff --git a/package.json b/package.json
index 299a240..954dde5 100644
--- a/package.json
+++ b/package.json
@@ -8,7 +8,7 @@
     "start": "node index.js",
     "dev": "node --watch index.js",
     "test": "node --test test/",
-    "test:browser": "node --test --test-force-exit --test-timeout=300000 browser-tests/clock.test.js browser-tests/helpers.test.js browser-tests/editing.test.js browser-tests/scheduling.test.js browser-tests/layout.test.js browser-tests/phone.test.js browser-tests/storage.test.js browser-tests/held-edit.test.js browser-tests/actions.test.js browser-tests/conflicts.test.js browser-tests/reorder.test.js browser-tests/history.test.js browser-tests/gantt-marks.test.js browser-tests/hide-tasks.test.js browser-tests/date-window.test.js browser-tests/phase-paths.test.js browser-tests/static.test.js",
+    "test:browser": "node --test --test-force-exit --test-timeout=300000 browser-tests/clock.test.js browser-tests/helpers.test.js browser-tests/editing.test.js browser-tests/scheduling.test.js browser-tests/layout.test.js browser-tests/phone.test.js browser-tests/storage.test.js browser-tests/held-edit.test.js browser-tests/actions.test.js browser-tests/conflicts.test.js browser-tests/reorder.test.js browser-tests/history.test.js browser-tests/gantt-marks.test.js browser-tests/hide-tasks.test.js browser-tests/date-window.test.js browser-tests/phase-paths.test.js browser-tests/timeline-groups.test.js browser-tests/static.test.js",
     "build:static": "node scripts/build-static.js"
   },
   "engines": {
diff --git a/public/js/chart/timeline.js b/public/js/chart/timeline.js
index 66a47c4..97429b5 100644
--- a/public/js/chart/timeline.js
+++ b/public/js/chart/timeline.js
@@ -11,7 +11,8 @@ const LANE_GAP = 6;
 const STEM_LEVEL = 40;
 
 /**
- * groups: [{ label, color, items: [{ key, task, label, start, end, milestone, color, tip }] }]
+ * groups: [{ label, color, phases: [{ id, label }], items: [{ key, task, label, start, end, milestone, color, tip, phase, lead }] }]
+ * Below the band each group's bars go by phase (see phaseSections).
  */
 export function layoutTimeline({ groups, pal, text, width, today, title, subtitle, legend, selectedTask = null, showConflicts = true, note = null, window: picked = null }) {
   const margin = 20;
@@ -111,77 +112,98 @@ export function layoutTimeline({ groups, pal, text, width, today, title, subtitl
     if (showConflicts && p.m.conflict) prims.band.push(...conflictBadge(p.cx - 7, bandY - 7, pal, { tip: p.m.tip, task: p.m.task }, 6));
   }
 
-  // ---- bars below the band, packed into lanes ----
+  // ---- bars below the band: a section per phase, each packed into its own lanes ----
   let y = bandY + BAND_H + 14;
   const badges = []; // over the bars and their labels
   const barsTop = y;
+  // Draws a bar in the first of `lanes` (row ends, from `top` down) with room for it.
+  const drawBar = (bar, lanes, top) => {
+    // A bar reaching past the band's ends is cut there; its label keeps the real dates.
+    const cutLeft = toN(bar.start) < startN;
+    const cutRight = toN(bar.end) > endN;
+    const x = X(Math.max(toN(bar.start), startN));
+    const w = Math.max(6, X(Math.min(toN(bar.end), endN) + 1) - x);
+    const dates = bar.start === bar.end ? fmtDate(bar.start) : `${fmtDate(bar.start)} – ${fmtDate(bar.end)}`;
+    const full = `${cutLeft ? '‹ ' : ''}${bar.label} · ${dates}${cutRight ? ' ›' : ''}`;
+    // A conflict mark sits inside the bar's left end, or just left of a bar too short for it.
+    const mark = showConflicts && bar.conflict;
+    const markInside = mark && w >= 24;
+    const pad = markInside ? 16 : 0;
+    const markOutside = mark && !markInside ? 18 : 0;
+    const inside = text.width(full, 12, 500) + 16 + pad <= w ? full : text.width(bar.label, 12, 500) + 16 + pad <= w ? bar.label : null;
+    let outside = null;
+    let reach = x + w;
+    if (!inside) {
+      const room = width - margin - (x + w) - 6;
+      const wanted = text.truncate(full, Math.max(0, Math.min(room, 300)), 12);
+      if (wanted && wanted !== '…') {
+        outside = wanted;
+        reach = x + w + 6 + text.width(outside, 12);
+      } else {
+        // No room on the right; put the label on the left of the bar.
+        const roomLeft = x - margin - 6 - markOutside;
+        const left = text.truncate(full, Math.max(0, Math.min(roomLeft, 300)), 12);
+        if (left && left !== '…') bar.leftLabel = left;
+      }
+    }
+    const leftEdge = (bar.leftLabel ? x - 6 - text.width(bar.leftLabel, 12) : x) - markOutside;
+    let lane = lanes.findIndex((end) => leftEdge >= end + 8);
+    if (lane === -1) {
+      lane = lanes.length;
+      lanes.push(0);
+    }
+    lanes[lane] = reach;
+    const barY = top + lane * (BAR_H + LANE_GAP);
+    prims.below.push({ t: 'rect', x, y: barY, w, h: BAR_H, r: 5, fill: bar.color, tip: bar.tip, task: bar.task, name: bar.label });
+    if (selectedTask && bar.task === selectedTask) prims.below.push({ t: 'rect', x: x - 3, y: barY - 3, w: w + 6, h: BAR_H + 6, r: 7, stroke: pal.selected, strokeWidth: 2, tip: bar.tip, task: bar.task, selected: 'ring' });
+    if (mark) badges.push(...conflictBadge(markInside ? x + 12 : x - 10, barY + BAR_H / 2, pal, { tip: bar.tip, task: bar.task }, 7));
+    if (bar.progress > 0 && bar.progress < 100) {
+      prims.below.push({ t: 'rect', x: x + 4, y: barY + BAR_H - 6, w: Math.max(2, (w - 8) * bar.progress / 100), h: 3, r: 1.5, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, name: `Progress: ${bar.label}` });
+    }
+    if (inside) {
+      prims.below.push({ t: 'text', x: x + 8 + pad, y: barY + BAR_H / 2 - 2, s: inside, size: 12, weight: 500, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, w: w - 10 - pad });
+    } else if (outside) {
+      prims.below.push({ t: 'text', x: x + w + 6, y: barY + BAR_H / 2, s: outside, size: 12, fill: pal.ink, tip: bar.tip, task: bar.task });
+    } else if (bar.leftLabel) {
+      prims.below.push({ t: 'text', x: x - 6 - markOutside, y: barY + BAR_H / 2, s: bar.leftLabel, size: 12, fill: pal.ink, anchor: 'end', tip: bar.tip, task: bar.task });
+    }
+  };
   groups.forEach((group) => {
-    const bars = group.items
-      .filter((i) => !i.milestone)
-      .sort((a, b) => toN(a.start) - toN(b.start) || toN(a.end) - toN(b.end));
+    // A section with nothing in view, every task hidden or outside the From / To window,
+    // is left out together with its line. A phase bar outside the window leaves its name.
+    const sections = phaseSections(group)
+      .map((section) => ({ ...section, lead: section.lead && inView(section.lead) ? section.lead : null, bars: section.bars.filter(inView) }))
+      .filter((section) => section.lead || section.bars.length);
     if (multi) {
       prims.below.push({ t: 'rect', x: margin, y: y + 3, w: 10, h: 10, r: 3, fill: group.color });
       prims.below.push({ t: 'text', x: margin + 15, y: y + 8, s: group.label, size: 12.5, weight: 600, fill: pal.ink, name: group.label });
       y += 20;
     }
-    if (!bars.length && multi) {
-      prims.below.push({ t: 'text', x: margin + 15, y: y + 6, s: group.items.length ? 'Milestones shown above' : 'Nothing to show', size: 11.5, fill: pal.ink3 });
+    if (!sections.length && multi) {
+      prims.below.push({ t: 'text', x: margin + 15, y: y + 6, s: group.items.some((i) => i.milestone && inView(i)) ? 'Milestones shown above' : 'Nothing to show', size: 11.5, fill: pal.ink3 });
       y += 18;
     }
-    const lanes = [];
-    for (const bar of bars) {
-      if (toN(bar.end) < startN || toN(bar.start) > endN) continue;
-      // A bar reaching past the band's ends is cut there; its label keeps the real dates.
-      const cutLeft = toN(bar.start) < startN;
-      const cutRight = toN(bar.end) > endN;
-      const x = X(Math.max(toN(bar.start), startN));
-      const w = Math.max(6, X(Math.min(toN(bar.end), endN) + 1) - x);
-      const dates = bar.start === bar.end ? fmtDate(bar.start) : `${fmtDate(bar.start)} – ${fmtDate(bar.end)}`;
-      const full = `${cutLeft ? '‹ ' : ''}${bar.label} · ${dates}${cutRight ? ' ›' : ''}`;
-      // A conflict mark sits inside the bar's left end, or just left of a bar too short for it.
-      const mark = showConflicts && bar.conflict;
-      const markInside = mark && w >= 24;
-      const pad = markInside ? 16 : 0;
-      const markOutside = mark && !markInside ? 18 : 0;
-      const inside = text.width(full, 12, 500) + 16 + pad <= w ? full : text.width(bar.label, 12, 500) + 16 + pad <= w ? bar.label : null;
-      let outside = null;
-      let reach = x + w;
-      if (!inside) {
-        const room = width - margin - (x + w) - 6;
-        const wanted = text.truncate(full, Math.max(0, Math.min(room, 300)), 12);
-        if (wanted && wanted !== '…') {
-          outside = wanted;
-          reach = x + w + 6 + text.width(outside, 12);
-        } else {
-          // No room on the right; put the label on the left of the bar.
-          const roomLeft = x - margin - 6 - markOutside;
-          const left = text.truncate(full, Math.max(0, Math.min(roomLeft, 300)), 12);
-          if (left && left !== '…') bar.leftLabel = left;
-        }
-      }
-      const leftEdge = (bar.leftLabel ? x - 6 - text.width(bar.leftLabel, 12) : x) - markOutside;
-      let lane = lanes.findIndex((end) => leftEdge >= end + 8);
-      if (lane === -1) {
-        lane = lanes.length;
-        lanes.push(0);
+    sections.forEach((section, index) => {
+      // A faint line between phases, so a task can't be read as part of the phase above it.
+      if (index) {
+        prims.below.push({ t: 'line', x1: margin, y1: y + 2, x2: width - margin, y2: y + 2, stroke: pal.gridStrong, width: 1, name: 'Phase divider' });
+        y += 10;
       }
-      lanes[lane] = reach;
-      const barY = y + lane * (BAR_H + LANE_GAP);
-      prims.below.push({ t: 'rect', x, y: barY, w, h: BAR_H, r: 5, fill: bar.color, tip: bar.tip, task: bar.task, name: bar.label });
-      if (selectedTask && bar.task === selectedTask) prims.below.push({ t: 'rect', x: x - 3, y: barY - 3, w: w + 6, h: BAR_H + 6, r: 7, stroke: pal.selected, strokeWidth: 2, tip: bar.tip, task: bar.task, selected: 'ring' });
-      if (mark) badges.push(...conflictBadge(markInside ? x + 12 : x - 10, barY + BAR_H / 2, pal, { tip: bar.tip, task: bar.task }, 7));
-      if (bar.progress > 0 && bar.progress < 100) {
-        prims.below.push({ t: 'rect', x: x + 4, y: barY + BAR_H - 6, w: Math.max(2, (w - 8) * bar.progress / 100), h: 3, r: 1.5, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, name: `Progress: ${bar.label}` });
+      // All tasks has no phase bars, so a small name starts the section instead. Tasks under no
+      // phase are only called "Other" when there are phases to tell them from.
+      if (!section.lead && !(section.other && sections.length === 1)) {
+        prims.below.push({ t: 'text', x: margin, y: y + 6, s: text.truncate(section.label, usable, 11, 600), size: 11, weight: 600, fill: pal.ink3, name: `Phase: ${section.label}` });
+        y += 18;
       }
-      if (inside) {
-        prims.below.push({ t: 'text', x: x + 8 + pad, y: barY + BAR_H / 2 - 2, s: inside, size: 12, weight: 500, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, w: w - 10 - pad });
-      } else if (outside) {
-        prims.below.push({ t: 'text', x: x + w + 6, y: barY + BAR_H / 2, s: outside, size: 12, fill: pal.ink, tip: bar.tip, task: bar.task });
-      } else if (bar.leftLabel) {
-        prims.below.push({ t: 'text', x: x - 6 - markOutside, y: barY + BAR_H / 2, s: bar.leftLabel, size: 12, fill: pal.ink, anchor: 'end', tip: bar.tip, task: bar.task });
+      // The phase's own bar has a row to itself, with its tasks packed by date below it.
+      if (section.lead) {
+        drawBar(section.lead, [], y);
+        y += BAR_H + LANE_GAP;
       }
-    }
-    y += lanes.length * (BAR_H + LANE_GAP);
+      const lanes = [];
+      for (const bar of section.bars) drawBar(bar, lanes, y);
+      y += lanes.length * (BAR_H + LANE_GAP);
+    });
     if (multi) y += 8;
   });
   prims.below.push(...badges);
@@ -222,6 +244,40 @@ export function layoutTimeline({ groups, pal, text, width, today, title, subtitl
   };
 }
 
+// ---- phases -----------------------------------------------------------------
+
+const byDate = (a, b) => toN(a.start) - toN(b.start) || toN(a.end) - toN(b.end);
+
+// A group's bars split by phase: each phase in task-list order, led by its own bar when
+// it's shown, then the tasks under no phase together as "Other", each packed by date.
+export function phaseSections(group) {
+  const bars = group.items.filter((i) => !i.milestone);
+  const phases = group.phases ?? [];
+  const known = new Set(phases.map((p) => p.id));
+  return [
+    ...phases.map((p) => ({
+      label: p.label,
+      lead: bars.find((b) => b.lead && b.phase === p.id) ?? null,
+      bars: bars.filter((b) => !b.lead && b.phase === p.id).sort(byDate),
+    })),
+    { label: 'Other', other: true, lead: null, bars: bars.filter((b) => !known.has(b.phase)).sort(byDate) },
+  ];
+}
+
+// The top-level summaries (phases) in task-list order, and the phase each task sits under:
+// a task's top-level ancestor if that's a summary, else null.
+function phasesOf(project) {
+  const byId = new Map(project.tasks.map((t) => [t.id, t]));
+  const phases = project.tasks.filter((t) => !t.parentId && t.computed.isSummary);
+  const ids = new Set(phases.map((t) => t.id));
+  const phaseOf = (task) => {
+    let top = task;
+    while (top.parentId && byId.has(top.parentId)) top = byId.get(top.parentId);
+    return ids.has(top.id) ? top.id : null;
+  };
+  return { phases: phases.map((t) => ({ id: t.id, label: t.name })), phaseOf };
+}
+
 // ---- item selection ---------------------------------------------------------
 
 function itemFrom(task, color, state, projectName) {
@@ -255,19 +311,25 @@ export function projectGroups(project, scope, colorFn, state, hidden = new Set()
   const color = colorFn(project.color);
   const hiddenAll = hiddenIn(project, hidden);
   const visible = { ...project, tasks: project.tasks.filter((t) => !hiddenAll.has(t.id)) };
+  const { phases, phaseOf } = phasesOf(visible);
   const items = selectTasks(visible, scope).map((t) => {
-    const item = itemFrom(t, color, state);
+    const item = { ...itemFrom(t, color, state), ...phaseFields(t, phaseOf) };
     const fit = visibleSpan(t, project, hiddenAll);
     return fit === undefined ? item : { ...item, fit };
   });
-  return [{ label: project.name, color, items }];
+  return [{ label: project.name, color, items, phases }];
 }
 
+// Which phase an item sits under, and whether it's that phase's own bar.
+const phaseFields = (task, phaseOf) => ({ phase: phaseOf(task), lead: !task.parentId && task.computed.isSummary });
+
 export function portfolioGroups(state, scope, colorFn) {
   return state.projects
     .filter((p) => p.tasks.length)
     .map((project) => {
       const color = colorFn(project.color);
-      return { label: project.name, color, items: selectTasks(project, scope).map((t) => itemFrom(t, color, state, project.name)) };
+      const { phases, phaseOf } = phasesOf(project);
+      const items = selectTasks(project, scope).map((t) => ({ ...itemFrom(t, color, state, project.name), ...phaseFields(t, phaseOf) }));
+      return { label: project.name, color, items, phases };
     });
 }
diff --git a/test/timeline-groups.test.js b/test/timeline-groups.test.js
new file mode 100644
index 0000000..be3daaf
--- /dev/null
+++ b/test/timeline-groups.test.js
@@ -0,0 +1,124 @@
+// FEAT-007: the Timeline's bars below the band go by phase. Each top-level summary (phase)
+// makes a group in task-list order: its own bar first on a row of its own, then its tasks
+// packed by date, with a faint line before the next group. Tasks under no phase share an
+// "Other" group at the end. A group with nothing to show is left out, with its line.
+import test from 'node:test';
+import assert from 'node:assert/strict';
+import { computeSchedule } from '../public/shared/scheduler.js';
+
+// The chart modules measure text with a canvas when they load; the layout itself only
+// needs the measurer it's given, so a stand-in is enough here.
+globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }), addEventListener() {} };
+const { layoutTimeline, phaseSections, portfolioGroups, projectGroups } = await import('../public/js/chart/timeline.js');
+const { PALETTES } = await import('../public/js/chart/core.js');
+
+const TODAY = '2026-12-03';
+const task = (id, fields = {}) => ({
+  id, name: id, parentId: null, start: '2026-12-01', duration: 3, milestone: false, manual: false,
+  status: 'not_started', progress: 0, deps: [], ...fields,
+});
+// Projects as the app holds them: each task carries its computed dates.
+const stateOf = (...projects) => {
+  const computed = computeSchedule(projects.map((p) => ({ calendar: {}, color: 'blue', ...p })), TODAY).tasks;
+  return { today: TODAY, projects: projects.map((p) => ({ color: 'blue', ...p, tasks: p.tasks.map((t) => ({ ...t, computed: computed.get(t.id) })) })) };
+};
+
+// Build is listed first but starts after Design, so task-list order and date order disagree.
+const twoPhases = () => ({
+  id: 'p', name: 'Plan', tasks: [
+    task('build', { name: 'Build' }),
+    task('order', { name: 'Order parts', parentId: 'build', start: '2026-12-16', duration: 10, onTimeline: true }),
+    task('assemble', { name: 'Assemble', parentId: 'build', start: '2027-01-11', duration: 10, onTimeline: true }),
+    task('design', { name: 'Design' }),
+    task('draw', { name: 'Drawings', parentId: 'design', start: '2026-12-14', duration: 5, onTimeline: true }),
+    task('quotes', { name: 'Quotes', parentId: 'design', start: '2026-12-21', duration: 3 }),
+    task('gate', { name: 'Gate', parentId: 'design', start: '2026-12-28', duration: 0, milestone: true }),
+    task('survey', { name: 'Site survey', start: '2026-11-30', duration: 2, onTimeline: true }),
+  ],
+});
+
+const text = { width: (s, size) => s.length * size * 0.55, truncate: (s) => s };
+const layout = (groups, extra = {}) => layoutTimeline({ groups, pal: PALETTES.light, text, width: 1200, today: TODAY, ...extra });
+const color = () => '#2a78d6';
+// Each task bar's top, and the phase dividers' heights, from the drawing.
+const barTops = (out) => new Map(out.primitives.filter((p) => p.t === 'rect' && p.task && !p.selected && !p.name?.startsWith('Progress') && !p.conflict).map((p) => [p.task, p.y]));
+const dividers = (out) => out.primitives.filter((p) => p.name === 'Phase divider').map((p) => p.y1);
+const phaseNames = (out) => out.primitives.filter((p) => p.name?.startsWith('Phase: ')).map((p) => p.s);
+
+test('items carry their phase, and groups list the phases in task-list order', () => {
+  const state = stateOf(twoPhases());
+  const [group] = projectGroups(state.projects[0], 'key', color, state);
+  assert.deepEqual(group.phases, [{ id: 'build', label: 'Build' }, { id: 'design', label: 'Design' }]);
+  const of = Object.fromEntries(group.items.map((i) => [i.key, `${i.phase}${i.lead ? '*' : ''}`]));
+  assert.deepEqual(of, { build: 'build*', order: 'build', assemble: 'build', design: 'design*', draw: 'design', gate: 'design', survey: 'null' });
+});
+
+test('sections: each phase led by its bar, tasks by date, then Other', () => {
+  const state = stateOf(twoPhases());
+  const [group] = projectGroups(state.projects[0], 'all', color, state);
+  const sections = phaseSections(group).map((s) => [s.label, s.lead?.key ?? null, s.bars.map((b) => b.key)]);
+  assert.deepEqual(sections, [
+    ['Build', null, ['order', 'assemble']],
+    ['Design', null, ['draw', 'quotes']],
+    ['Other', null, ['survey']],
+  ]);
+});
+
+test('key items: phase bar on its own row, its tasks below, next phase only after a line', () => {
+  const state = stateOf(twoPhases());
+  const out = layout(projectGroups(state.projects[0], 'key', color, state));
+  const y = barTops(out);
+  const lines = dividers(out);
+  assert.equal(lines.length, 2, 'a line before Design and before Other');
+  assert.ok(y.get('build') < y.get('order'), 'the phase bar comes first');
+  assert.ok(y.get('order') < lines[0] && y.get('assemble') < lines[0], 'Build\'s tasks stay above the line');
+  assert.ok(lines[0] < y.get('design') && y.get('design') < y.get('draw') && y.get('draw') < lines[1], 'Design follows the line, its bar first');
+  assert.ok(lines[1] < y.get('survey'), 'the loose task is in Other, at the end');
+  assert.equal(y.get('order'), y.get('assemble'), 'tasks in a phase still share rows by date');
+  assert.deepEqual(phaseNames(out), ['Other'], 'phases with bars need no name; Other has one');
+  assert.ok(!y.has('gate'), 'milestones stay above the band');
+});
+
+test('all tasks: a small name starts each phase instead of its bar', () => {
+  const state = stateOf(twoPhases());
+  const out = layout(projectGroups(state.projects[0], 'all', color, state));
+  assert.deepEqual(phaseNames(out), ['Build', 'Design', 'Other']);
+  const y = barTops(out);
+  assert.ok(!y.has('build') && !y.has('design'));
+  const [l1, l2] = dividers(out);
+  assert.ok(y.get('assemble') < l1 && l1 < y.get('draw') && y.get('quotes') < l2 && l2 < y.get('survey'));
+});
+
+test('a project with no phases is drawn as before: one group, no line, no name', () => {
+  const state = stateOf({ id: 'p', name: 'Plan', tasks: [task('a'), task('b', { start: '2026-12-10' })] });
+  const out = layout(projectGroups(state.projects[0], 'all', color, state));
+  assert.deepEqual(dividers(out), []);
+  assert.deepEqual(phaseNames(out), []);
+  assert.equal(barTops(out).get('a'), barTops(out).get('b'));
+});
+
+test('a phase with nothing to show is left out with its line', () => {
+  const state = stateOf(twoPhases());
+  const [project] = state.projects;
+  // Hidden: Build and everything under it.
+  const hidden = layout(projectGroups(project, 'key', color, state, new Set(['build'])));
+  assert.equal(dividers(hidden).length, 1, 'only the line before Other');
+  assert.ok(!barTops(hidden).has('order'));
+  // A window ending before Build's first task leaves Build out on All tasks.
+  const windowed = layout(projectGroups(project, 'all', color, state), { window: { start: '2026-11-30', end: '2026-12-15' } });
+  assert.deepEqual(phaseNames(windowed), ['Design', 'Other']);
+  assert.equal(dividers(windowed).length, 1);
+  // Hiding a phase's only shown task on All tasks leaves the phase out too.
+  const noDesign = layout(projectGroups(project, 'all', color, state, new Set(['draw', 'quotes', 'gate'])));
+  assert.deepEqual(phaseNames(noDesign), ['Build', 'Other']);
+});
+
+test('the All projects Timeline: each project, then its phases in task-list order', () => {
+  const state = stateOf(twoPhases(), { id: 'q', name: 'Second', tasks: [task('ph', { name: 'Phase Q' }), task('qa', { parentId: 'ph', start: '2026-11-25' })] });
+  const groups = portfolioGroups(state, 'all', color);
+  assert.deepEqual(groups.map((g) => g.phases.map((p) => p.label)), [['Build', 'Design'], ['Phase Q']]);
+  const out = layout(groups);
+  assert.deepEqual(phaseNames(out), ['Build', 'Design', 'Other', 'Phase Q']);
+  const y = barTops(out);
+  assert.ok(y.get('survey') < y.get('qa'), 'the second project starts after the first, earlier dates or not');
+});
```
