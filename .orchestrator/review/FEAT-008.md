---
id: FEAT-008
branch: item/FEAT-008-hiding-projects-from-all-proje
base: master
made: 2026-12-04 21:32
---

## Commits
e220298 Hide projects from All projects (FEAT-008)

## Stat
 browser-tests/hidden-projects.test.js | 196 ++++++++++++++++++++++++++++++++++++++++++++++++++++++
 package.json                          |   2 +-
 public/js/app.js                      |  48 ++++++++++---
 public/js/chart/gantt.js              |   7 +-
 public/js/chart/timeline.js           |   5 +-
 public/js/ctx.js                      |  14 ++++
 public/js/views/charts.js             |   6 +-
 public/js/views/dialogs.js            |   4 ++
 public/js/views/links.js              |   7 +-
 public/js/views/overview.js           |   3 +-
 public/shared/store-core.js           |  14 ++++
 public/styles.css                     |   1 +
 test/hidden-projects.test.js          | 159 +++++++++++++++++++++++++++++++++++++++++++
 13 files changed, 444 insertions(+), 22 deletions(-)

## Diff
```diff
diff --git a/browser-tests/hidden-projects.test.js b/browser-tests/hidden-projects.test.js
new file mode 100644
index 0000000..50f5064
--- /dev/null
+++ b/browser-tests/hidden-projects.test.js
@@ -0,0 +1,196 @@
+// Hiding projects from All projects (FEAT-008): a project's settings hide it, All projects
+// leaves it out of its cards, tiles and charts unless "Show hidden" is ticked (until reload),
+// the sidebar keeps it under "Hidden", and its links still move other projects.
+
+import { after, before, describe, test } from 'node:test';
+import assert from 'node:assert/strict';
+import { CONCURRENCY, launchBrowser, openApp, pressText, project, savedProjects, soon, task } from './helpers.js';
+
+// Every task ends before the pinned today (Dec 3), so each one is late.
+// alpha waits on hush (a link from the hidden project); beta waits on alpha.
+const projects = () => [
+  project('alpha', [
+    task('alpha-one'),
+    task('alpha-two', { deps: [{ taskId: 'hush-task', type: 'FS', lag: 0 }] }),
+  ]),
+  project('beta', [
+    task('beta-one'),
+    task('beta-two', { deps: [{ taskId: 'alpha-one', type: 'FS', lag: 0 }] }),
+  ]),
+  { ...project('hush', [task('hush-task')]), hidden: true },
+];
+
+const tiles = (page) => page.$$eval('.tiles .tile', (els) => Object.fromEntries(els.map((el) => [el.querySelector('.k').textContent, Number(el.querySelector('.v').textContent)])));
+const cards = (page) => page.$$eval('.project-card h2', (els) => els.map((el) => el.textContent));
+const subtitle = (page) => page.$eval('.topbar .subtitle', (el) => el.textContent);
+const viewText = (page) => page.$eval('.view', (el) => el.textContent);
+const ganttRows = (page) => page.$$eval('.pane-labels text[data-task]', (els) => [...new Set(els.map((el) => el.getAttribute('data-task')))]);
+// Projects listed in the sidebar, outside and inside the Hidden group.
+const sidebar = (page) => page.$eval('.sidebar', (side) => {
+  const name = (a) => a.querySelector('.truncate').textContent;
+  const all = [...side.querySelectorAll('a.nav-item[href^="#/p/"]')];
+  return {
+    shown: all.filter((a) => !a.closest('.nav-hidden')).map(name),
+    hidden: all.filter((a) => a.closest('.nav-hidden')).map(name),
+    summary: side.querySelector('.nav-hidden summary')?.textContent ?? null,
+    open: side.querySelector('.nav-hidden')?.open ?? null,
+  };
+});
+const showHidden = '.topbar [name=showHiddenProjects]';
+
+const openSettings = async (page) => {
+  await page.waitForSelector('[aria-label="Project settings"]');
+  await page.click('[aria-label="Project settings"]');
+  await page.waitForSelector('dialog [name=hidden]');
+};
+const saveSettings = async (page) => {
+  await page.click('dialog [data-action=save-project]');
+  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
+};
+
+describe('hiding projects from All projects', { concurrency: CONCURRENCY }, () => {
+  let browser;
+  before(async () => { browser = await launchBrowser(); });
+  after(() => browser?.close());
+
+  const scenario = (name, hash, body, options = {}) => test(name, async () => {
+    const app = await openApp(browser, { projects: projects(), hash, viewport: { width: 1400, height: 900 }, ...options });
+    let problems;
+    try {
+      await app.page.waitForSelector('.view');
+      await body(app.page);
+    } finally {
+      problems = await app.close();
+    }
+    assert.deepEqual(problems, []);
+  });
+
+  scenario('the overview leaves a hidden project out of its cards, tiles and Needs attention', '#/', async (page) => {
+    await page.waitForSelector('.project-card');
+    assert.deepEqual(await cards(page), ['alpha', 'beta']);
+    assert.equal(await subtitle(page), '2 projects');
+    const t = await tiles(page);
+    assert.equal(t['Active projects'], 2);
+    assert.equal(t['Open tasks'], 4);
+    assert.equal(t.Late, 4);
+    // Only alpha → beta has both ends on show.
+    assert.equal(t['Cross-project links'], 1);
+    const attention = await page.$eval('.table-wrap', (el) => el.textContent);
+    assert.match(attention, /alpha-one/);
+    assert.doesNotMatch(attention, /hush/);
+  });
+
+  scenario('"Show 1 hidden project" brings it back on every All projects tab, until a reload', '#/', async (page) => {
+    await page.waitForSelector(showHidden);
+    assert.match(await page.$eval('.topbar label.check', (el) => el.textContent), /Show 1 hidden project/);
+    assert.equal(await page.$eval(showHidden, (el) => el.checked), false);
+    await page.click(showHidden);
+    await soon(async () => assert.deepEqual(await cards(page), ['alpha', 'beta', 'hush']));
+    assert.equal(await subtitle(page), '3 projects');
+    const t = await tiles(page);
+    assert.deepEqual([t['Active projects'], t['Open tasks'], t.Late, t['Cross-project links']], [3, 5, 5, 2]);
+    assert.match(await page.$eval('.table-wrap', (el) => el.textContent), /hush-task/);
+
+    await pressText(page, '.tabs a', 'Gantt');
+    await soon(async () => assert.ok((await ganttRows(page)).includes('project:hush')));
+    await pressText(page, '.tabs a', 'Timeline');
+    await soon(async () => assert.match(await viewText(page), /hush/));
+    await pressText(page, '.tabs a', 'Links');
+    await soon(async () => assert.equal(await page.$eval('.view .section-title h2', (el) => el.textContent), '2 cross-project links'));
+
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await page.waitForSelector(showHidden);
+    assert.equal(await page.$eval(showHidden, (el) => el.checked), false);
+    await soon(async () => assert.doesNotMatch(await viewText(page), /hush/));
+  });
+
+  scenario('the All projects Gantt leaves it out', '#/portfolio/gantt', async (page) => {
+    await page.waitForSelector('.pane-labels');
+    const rows = await ganttRows(page);
+    assert.ok(rows.includes('project:alpha') && rows.includes('project:beta'), rows.join());
+    assert.ok(!rows.includes('project:hush') && !rows.includes('hush-task'), rows.join());
+    assert.equal(await subtitle(page), '2 projects');
+  });
+
+  scenario('the All projects Timeline leaves it out', '#/portfolio/timeline', async (page) => {
+    await soon(async () => assert.match(await viewText(page), /alpha/));
+    assert.doesNotMatch(await viewText(page), /hush/);
+  });
+
+  scenario('the All projects Links leaves out links to it', '#/portfolio/links', async (page) => {
+    await soon(async () => assert.equal(await page.$eval('.view .section-title h2', (el) => el.textContent), '1 cross-project link'));
+    const text = await viewText(page);
+    assert.match(text, /beta-two/);
+    assert.doesNotMatch(text, /hush/);
+  });
+
+  scenario('the sidebar keeps it in a closed Hidden group that opens its own pages', '#/', async (page) => {
+    assert.deepEqual(await sidebar(page), { shown: ['alpha', 'beta'], hidden: ['hush'], summary: 'Hidden (1)', open: false });
+    await page.click('.nav-hidden summary');
+    await soon(async () => assert.equal((await sidebar(page)).open, true));
+    await page.click('.nav-hidden a.nav-item');
+    await soon(async () => assert.equal(await page.evaluate(() => location.hash), '#/p/hush/tasks'));
+    await soon(async () => assert.match(await viewText(page), /hush-task/));
+    assert.equal(await page.$eval('.nav-hidden a.nav-item', (a) => a.getAttribute('aria-current')), 'page');
+    // Opened straight from a link, the group shows the page being looked at.
+    await page.reload({ waitUntil: 'domcontentloaded' });
+    await page.waitForSelector('.nav-hidden');
+    assert.equal((await sidebar(page)).open, true);
+    // Its own charts work as before.
+    await pressText(page, '.tabs a', 'Gantt');
+    await soon(async () => assert.ok((await ganttRows(page)).includes('hush-task')));
+    await pressText(page, '.tabs a', 'Links');
+    await soon(async () => assert.match(await viewText(page), /alpha-two/));
+  });
+
+  scenario('a link from a hidden project still shows, and still moves, on the waiting project\'s Gantt', '#/p/alpha/gantt', async (page) => {
+    await page.waitForSelector('.pane-labels');
+    assert.ok((await ganttRows(page)).includes('hush-task'), 'hush-task is an external row');
+    const alpha = (await savedProjects(page)).find((p) => p.id === 'alpha');
+    assert.ok(alpha.tasks.find((t) => t.id === 'alpha-two').deps.some((d) => d.taskId === 'hush-task'));
+    // Both start Nov 2 in the file; alpha-two waits for hush-task to finish.
+    const bar = (id) => page.$eval(`.pane-body rect[data-task="${id}"]`, (el) => ({ x: Number(el.getAttribute('x')), w: Number(el.getAttribute('width')) }));
+    const hush = await bar('hush-task');
+    const two = await bar('alpha-two');
+    assert.ok(two.x >= hush.x + hush.w - 1, `alpha-two at ${two.x}, hush-task ends at ${hush.x + hush.w}`);
+  });
+
+  for (const saving of [true, false]) {
+    scenario(`Project settings hide and unhide a project (${saving ? 'server' : 'this browser'})`, '#/p/beta/tasks', async (page) => {
+      await openSettings(page);
+      assert.equal(await page.$eval('dialog [name=hidden]', (el) => el.checked), false);
+      assert.match(await page.$eval('dialog', (d) => d.textContent), /Hide from All projects/);
+      await page.click('dialog [name=hidden]');
+      await saveSettings(page);
+      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'beta').hidden, true));
+      await soon(async () => assert.deepEqual((await sidebar(page)).hidden, ['beta', 'hush']));
+      assert.equal((await sidebar(page)).open, true, 'beta is the page being shown');
+
+      await page.click('.nav-item[href="#/"]');
+      await soon(async () => assert.deepEqual(await cards(page), ['alpha']));
+      assert.equal((await tiles(page))['Cross-project links'], 0);
+      assert.match(await page.$eval('.topbar label.check', (el) => el.textContent), /Show 2 hidden projects/);
+
+      await page.click('.nav-hidden a[href^="#/p/beta/"]');
+      await openSettings(page);
+      assert.equal(await page.$eval('dialog [name=hidden]', (el) => el.checked), true);
+      await page.click('dialog [name=hidden]');
+      await saveSettings(page);
+      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'beta').hidden, undefined));
+      assert.deepEqual((await sidebar(page)).shown, ['alpha', 'beta']);
+      await page.click('.nav-item[href="#/"]');
+      await soon(async () => assert.deepEqual(await cards(page), ['alpha', 'beta']));
+    }, { saving });
+  }
+
+  test('with nothing hidden there is no Show hidden box and no Hidden group', async () => {
+    const app = await openApp(browser, { projects: projects().slice(0, 2), hash: '#/' });
+    try {
+      await app.page.waitForSelector('.project-card');
+      assert.equal(await app.page.$(showHidden), null);
+      assert.equal(await app.page.$('.nav-hidden'), null);
+    } finally {
+      assert.deepEqual(await app.close(), []);
+    }
+  });
+});
diff --git a/package.json b/package.json
index 299a240..beb9827 100644
--- a/package.json
+++ b/package.json
@@ -8,7 +8,7 @@
     "start": "node index.js",
     "dev": "node --watch index.js",
     "test": "node --test test/",
-    "test:browser": "node --test --test-force-exit --test-timeout=300000 browser-tests/clock.test.js browser-tests/helpers.test.js browser-tests/editing.test.js browser-tests/scheduling.test.js browser-tests/layout.test.js browser-tests/phone.test.js browser-tests/storage.test.js browser-tests/held-edit.test.js browser-tests/actions.test.js browser-tests/conflicts.test.js browser-tests/reorder.test.js browser-tests/history.test.js browser-tests/gantt-marks.test.js browser-tests/hide-tasks.test.js browser-tests/date-window.test.js browser-tests/phase-paths.test.js browser-tests/static.test.js",
+    "test:browser": "node --test --test-force-exit --test-timeout=300000 browser-tests/clock.test.js browser-tests/helpers.test.js browser-tests/editing.test.js browser-tests/scheduling.test.js browser-tests/layout.test.js browser-tests/phone.test.js browser-tests/storage.test.js browser-tests/held-edit.test.js browser-tests/actions.test.js browser-tests/conflicts.test.js browser-tests/reorder.test.js browser-tests/history.test.js browser-tests/gantt-marks.test.js browser-tests/hide-tasks.test.js browser-tests/date-window.test.js browser-tests/phase-paths.test.js browser-tests/hidden-projects.test.js browser-tests/static.test.js",
     "build:static": "node scripts/build-static.js"
   },
   "engines": {
diff --git a/public/js/app.js b/public/js/app.js
index e647fa9..e18ab32 100644
--- a/public/js/app.js
+++ b/public/js/app.js
@@ -65,22 +65,41 @@ addEventListener('hashchange', () => {
 
 // ---- sidebar ----------------------------------------------------------------
 
+// The sidebar is redrawn on every change, so the Hidden group remembers being opened.
+let hiddenGroupOpen = false;
+
 function renderSidebar(route) {
   const mode = currentMode();
   const { projects } = ctx.data;
+  const navItem = (p) => h('a', {
+    class: 'nav-item',
+    href: `#/p/${p.id}/${route.projectId ? route.tab : 'tasks'}`,
+    'aria-current': route.projectId === p.id ? 'page' : null,
+  },
+  h('span', { class: 'dot', style: { background: projectColor(p.color, mode) } }),
+  h('span', { class: 'truncate' }, p.name),
+  p.summary.lateCount ? h('span', { class: 'count', title: `${plural(p.summary.lateCount, 'late task')}` }, p.summary.lateCount) : null);
+  // Hidden projects sit out of the way at the bottom, but their own pages still open.
+  // The group opens while one of them is the page being shown.
+  const hidden = projects.filter((p) => p.hidden);
+  const hiddenGroup = hidden.length
+    ? h('details', {
+      class: 'nav-hidden',
+      open: hiddenGroupOpen || hidden.some((p) => p.id === route.projectId),
+      ontoggle: (event) => {
+        hiddenGroupOpen = event.target.open;
+      },
+    },
+      h('summary', { class: 'nav-label' }, `Hidden (${hidden.length})`),
+      hidden.map(navItem))
+    : null;
   sidebar.replaceChildren(
     h('div', { class: 'brand' }, h('img', { src: logo, alt: '' }), 'Project Tracker'),
     h('a', { class: 'nav-item', href: '#/', 'aria-current': !route.projectId ? 'page' : null }, icon('grid'), 'All projects'),
     h('div', { class: 'nav-label' }, 'Projects',
       h('button', { class: 'btn ghost icon', style: { minHeight: '26px', minWidth: '26px', padding: '2px' }, 'aria-label': 'New project', title: 'New project', onclick: () => openProjectDialog() }, icon('plus'))),
-    ...projects.map((p) => h('a', {
-      class: 'nav-item',
-      href: `#/p/${p.id}/${route.projectId ? route.tab : 'tasks'}`,
-      'aria-current': route.projectId === p.id ? 'page' : null,
-    },
-    h('span', { class: 'dot', style: { background: projectColor(p.color, mode) } }),
-    h('span', { class: 'truncate' }, p.name),
-    p.summary.lateCount ? h('span', { class: 'count', title: `${plural(p.summary.lateCount, 'late task')}` }, p.summary.lateCount) : null)),
+    ...projects.filter((p) => !p.hidden).map(navItem),
+    hiddenGroup,
     h('div', { class: 'side-foot' },
       h('button', { class: 'nav-item', onclick: openImportDialog }, icon('upload'), 'Import projects'),
       h('a', { class: 'nav-item', href: '/api/export', download: true, onclick: exportFromBrowser }, icon('download'), 'Export all projects'),
@@ -167,8 +186,19 @@ function renderMain(route) {
     main.replaceChildren(header('Project Tracker', null), view);
     renderEmpty(view);
   } else {
+    const hiddenCount = ctx.hiddenProjectCount();
+    // Brings hidden projects back on every All projects tab, until the page reloads.
+    const showHidden = hiddenCount ? h('label', { class: 'check', style: { alignItems: 'center' } },
+      h('input', {
+        type: 'checkbox', name: 'showHiddenProjects', checked: ctx.showHiddenProjects, style: { marginTop: 0 },
+        onchange: (event) => {
+          ctx.showHiddenProjects = event.target.checked;
+          ctx.render();
+        },
+      }),
+      `Show ${plural(hiddenCount, 'hidden project')}`) : null;
     main.replaceChildren(
-      header('All projects', plural(ctx.data.projects.length, 'project')),
+      header('All projects', plural(ctx.portfolioProjects().length, 'project'), showHidden),
       tabs(PORTFOLIO_TABS, route.tab, (k) => `#/portfolio/${k}`),
       view,
     );
diff --git a/public/js/chart/gantt.js b/public/js/chart/gantt.js
index 965d895..0ef6c4f 100644
--- a/public/js/chart/gantt.js
+++ b/public/js/chart/gantt.js
@@ -731,12 +731,13 @@ export function projectRows(project, state, colorFn, collapsed = new Set(), hidd
 }
 
 // One group per project: the rollup bar, then anything worth seeing at this level.
-export function portfolioRows(state, colorFn, { detail = 'key', collapsed = new Set() } = {}) {
+// `projects` is the ones on show; `state` stays whole, for looking up any task.
+export function portfolioRows(state, colorFn, { detail = 'key', collapsed = new Set(), projects = state.projects } = {}) {
   const rows = [];
   const links = [];
   const crossIds = new Set(state.crossLinks.flatMap((l) => [l.fromTaskId, l.toTaskId]));
   const shown = new Set();
-  for (const project of state.projects) {
+  for (const project of projects) {
     const s = project.summary;
     const isCollapsed = collapsed.has(project.id);
     rows.push({
@@ -764,7 +765,7 @@ export function portfolioRows(state, colorFn, { detail = 'key', collapsed = new
       rows.push(taskRow(task, project, colorFn, state, { wbs: '', depth: 1, drag: false, baseline: null, tip: tipFor(task, state, project.name) }));
     }
   }
-  for (const project of state.projects) {
+  for (const project of projects) {
     for (const task of project.tasks) {
       if (!shown.has(task.id)) continue;
       for (const dep of task.deps) {
diff --git a/public/js/chart/timeline.js b/public/js/chart/timeline.js
index 66a47c4..ac16e37 100644
--- a/public/js/chart/timeline.js
+++ b/public/js/chart/timeline.js
@@ -263,8 +263,9 @@ export function projectGroups(project, scope, colorFn, state, hidden = new Set()
   return [{ label: project.name, color, items }];
 }
 
-export function portfolioGroups(state, scope, colorFn) {
-  return state.projects
+// `projects` is the ones on show; `state` stays whole, for looking up any task.
+export function portfolioGroups(state, scope, colorFn, projects = state.projects) {
+  return projects
     .filter((p) => p.tasks.length)
     .map((project) => {
       const color = colorFn(project.color);
diff --git a/public/js/ctx.js b/public/js/ctx.js
index 5e777d1..f4b0f84 100644
--- a/public/js/ctx.js
+++ b/public/js/ctx.js
@@ -34,6 +34,7 @@ export const ctx = {
   taskId: null,
   collapsed: new Set(),
   hidden: new Set(), // tasks hidden from a project's charts, until the page reloads
+  showHiddenProjects: false, // "Show N hidden projects" on All projects, until the page reloads
   dateWindow: new Map(), // { start, end } picked for a project's charts, by project id, until the page reloads
   filters: { search: '', poc: '', status: '' },
   actionFilters: { search: '', poc: '', status: '', showDone: true },
@@ -58,6 +59,19 @@ export const ctx = {
   project(id) {
     return ctx.data.projects.find((p) => p.id === id);
   },
+  // What All projects shows: hidden projects stay out unless asked for. Their own
+  // pages, and the schedule's links to them, are left alone.
+  portfolioProjects() {
+    return ctx.showHiddenProjects ? ctx.data.projects : ctx.data.projects.filter((p) => !p.hidden);
+  },
+  hiddenProjectCount() {
+    return ctx.data.projects.filter((p) => p.hidden).length;
+  },
+  // Cross-project links with both ends on show, so a count matches what's listed.
+  portfolioLinks() {
+    const shown = new Set(ctx.portfolioProjects().map((p) => p.id));
+    return ctx.data.crossLinks.filter((l) => shown.has(l.fromProjectId) && shown.has(l.toProjectId));
+  },
   findTask(id) {
     for (const project of ctx.data.projects) {
       const task = project.tasks.find((t) => t.id === id);
diff --git a/public/js/views/charts.js b/public/js/views/charts.js
index 969701b..5fa9742 100644
--- a/public/js/views/charts.js
+++ b/public/js/views/charts.js
@@ -29,7 +29,7 @@ function subtitleFor(project) {
 }
 
 function portfolioSpan() {
-  const dated = ctx.data.projects.filter((p) => p.summary.start);
+  const dated = ctx.portfolioProjects().filter((p) => p.summary.start);
   return {
     start: dated.map((p) => p.summary.start).sort()[0] ?? null,
     end: dated.map((p) => p.summary.end).sort().at(-1) ?? null,
@@ -168,7 +168,7 @@ export function renderGanttView(view, project) {
   // Hidden tasks leave a project's own chart only; the portfolio shows everything.
   const build = (fn, collapsed) => (project
     ? projectRows(project, ctx.data, fn, collapsed, ctx.hidden)
-    : portfolioRows(ctx.data, fn, { detail: options.detail, collapsed }));
+    : portfolioRows(ctx.data, fn, { detail: options.detail, collapsed, projects: ctx.portfolioProjects() }));
   const { rows, links } = build(colorFn, ctx.collapsed);
   const held = heldEdit();
 
@@ -561,7 +561,7 @@ export function renderTimelineView(view, project) {
   const pal = PALETTES[mode];
   const colorFn = (name) => projectColor(name, mode);
   const scope = ctx.timelineScope;
-  const build = (fn) => (project ? projectGroups(project, scope, fn, ctx.data, ctx.hidden) : portfolioGroups(ctx.data, scope, fn));
+  const build = (fn) => (project ? projectGroups(project, scope, fn, ctx.data, ctx.hidden) : portfolioGroups(ctx.data, scope, fn, ctx.portfolioProjects()));
   const groups = build(colorFn);
   const hasItems = groups.some((g) => g.items.length);
   const showConflicts = ctx.timelineConflicts;
diff --git a/public/js/views/dialogs.js b/public/js/views/dialogs.js
index 0f5e57b..5a480fa 100644
--- a/public/js/views/dialogs.js
+++ b/public/js/views/dialogs.js
@@ -18,6 +18,7 @@ export function openProjectDialog(project = null) {
   const skipHolidays = h('input', { type: 'checkbox', name: 'calendarDaysSkipHolidays', checked: !!project?.calendar?.calendarDaysSkipHolidays });
   // New projects start out being planned.
   const planning = h('input', { type: 'checkbox', name: 'planning', checked: project ? !!project.planning : true });
+  const hidden = h('input', { type: 'checkbox', name: 'hidden', checked: !!project?.hidden });
   const dayUnit = h('select', { name: 'defaultDayUnit' },
     h('option', { value: 'working', selected: project?.defaultDayUnit !== 'calendar' }, 'Working days'),
     h('option', { value: 'calendar', selected: project?.defaultDayUnit === 'calendar' }, 'Calendar days'));
@@ -49,6 +50,7 @@ export function openProjectDialog(project = null) {
       calendar: { workWeekends: weekends.checked, holidays: dates, calendarDaysSkipHolidays: skipHolidays.checked },
       defaultDayUnit: dayUnit.value,
       planning: planning.checked,
+      ...(project ? { hidden: hidden.checked } : {}),
       ...(color ? { color } : {}),
     };
     if (project) {
@@ -92,6 +94,8 @@ export function openProjectDialog(project = null) {
         h('small', {}, 'Calendar-day durations and lags count every day except these holidays. Weekends still count. Tasks counting calendar days move when you change this.'))),
       field('New tasks and links count', dayUnit),
       h('p', { class: 'small muted' }, 'Existing tasks and links keep what they count. You can still change any task or link on its own.'),
+      project ? h('label', { class: 'check' }, hidden, h('span', {}, 'Hide from All projects',
+        h('small', {}, 'Leaves it out of All projects\' cards, counts and charts. It stays in the sidebar under Hidden, and its links still move other projects\' dates.'))) : null,
       h('h3', {}, 'History'),
       h('label', { class: 'check' }, planning, h('span', {}, 'Still planning',
         h('small', {}, 'While the plan is being entered, changes to each task are kept in its "created" entry instead of being listed one by one. Setting a baseline turns this off.'))),
diff --git a/public/js/views/links.js b/public/js/views/links.js
index 463d699..8fe74ef 100644
--- a/public/js/views/links.js
+++ b/public/js/views/links.js
@@ -54,10 +54,11 @@ export function renderLinks(view, project) {
     addButton);
 
   if (!project) {
-    if (!all.length) return view.append(emptyState());
+    const shown = ctx.portfolioLinks();
+    if (!shown.length) return view.append(emptyState());
     return view.append(
-      h('div', { class: 'section-title' }, h('h2', {}, plural(all.length, 'cross-project link')), addButton),
-      linkTable(all, mode, 'links:all'),
+      h('div', { class: 'section-title' }, h('h2', {}, plural(shown.length, 'cross-project link')), addButton),
+      linkTable(shown, mode, 'links:all'),
     );
   }
 
diff --git a/public/js/views/overview.js b/public/js/views/overview.js
index d994d7f..ce24777 100644
--- a/public/js/views/overview.js
+++ b/public/js/views/overview.js
@@ -7,7 +7,8 @@ const openActions = (project) => project.actions.filter((a) => a.status !== 'com
 
 export function renderOverview(view) {
   const mode = currentMode();
-  const { projects, crossLinks } = ctx.data;
+  const projects = ctx.portfolioProjects();
+  const crossLinks = ctx.portfolioLinks();
   const sum = (key) => projects.reduce((total, p) => total + p.summary[key], 0);
   const tile = (value, label) => h('div', { class: 'card tile' }, h('div', { class: 'v' }, value), h('div', { class: 'k' }, label));
 
diff --git a/public/shared/store-core.js b/public/shared/store-core.js
index 965df43..5742daa 100644
--- a/public/shared/store-core.js
+++ b/public/shared/store-core.js
@@ -218,6 +218,8 @@ export class StoreCore {
       // Only new tasks and links use this, so changing it moves nothing.
       if (input.defaultDayUnit !== undefined) project.defaultDayUnit = cleanDayUnit(input.defaultDayUnit);
       if (input.planning !== undefined) setPlanning(project, !!input.planning);
+      // Only All projects reads this; the schedule and links don't change.
+      if (input.hidden !== undefined) setHidden(project, cleanHidden(input.hidden));
       project.updatedAt = new Date().toISOString();
       return id;
     }, { actor: cleanActor(input.actor), cause: 'the project calendar' });
@@ -781,6 +783,16 @@ function dropDeps(task, removed, reason, actor) {
 export const MERGE_WINDOW_MS = 10 * 60 * 1000;
 const MAX_STEPS = 100;
 
+// Kept only while true, like planning, so visible projects' data doesn't change.
+function cleanHidden(value) {
+  if (typeof value !== 'boolean') throw bad('Hidden must be true or false.');
+  return value;
+}
+function setHidden(project, on) {
+  if (on) project.hidden = true;
+  else delete project.hidden;
+}
+
 function setPlanning(project, on) {
   if (on) project.planning = true;
   else delete project.planning;
@@ -934,6 +946,8 @@ function parseImport(payload) {
       calendar: cleanCalendar(raw.calendar),
       defaultDayUnit: cleanDayUnit(raw.defaultDayUnit ?? 'working'),
       ...(raw.planning === true ? { planning: true } : {}),
+      // Older files have no flag, so their projects show on All projects.
+      ...(raw.hidden === true ? { hidden: true } : {}),
       baseline: parseBaseline(raw.baseline, own),
       createdAt: isoTimestamp(raw.createdAt),
       updatedAt: isoTimestamp(raw.updatedAt),
diff --git a/public/styles.css b/public/styles.css
index e3830f0..263362a 100644
--- a/public/styles.css
+++ b/public/styles.css
@@ -145,6 +145,7 @@ input[type=range] { width: 100%; accent-color: var(--accent); }
 .brand { display: flex; align-items: center; gap: 9px; padding: 4px 8px 14px; font-weight: 650; font-size: 15px; letter-spacing: -0.01em; }
 .brand img { width: 24px; height: 24px; }
 .nav-label { display: flex; align-items: center; justify-content: space-between; padding: 14px 8px 4px; font-size: 11.5px; font-weight: 650; color: var(--ink-3); letter-spacing: .03em; text-transform: uppercase; }
+.nav-hidden > summary { display: list-item; cursor: pointer; }
 .nav-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 34px; padding: 5px 8px; border: 0; border-radius: 7px; background: transparent; color: var(--ink-2); text-decoration: none; text-align: left; font-weight: 500; cursor: pointer; }
 .nav-item:hover { background: var(--surface-2); color: var(--ink); }
 .nav-item[aria-current=page] { background: var(--surface-3); color: var(--ink); font-weight: 600; }
diff --git a/test/hidden-projects.test.js b/test/hidden-projects.test.js
new file mode 100644
index 0000000..6c5ebf5
--- /dev/null
+++ b/test/hidden-projects.test.js
@@ -0,0 +1,159 @@
+// Hiding a project from All projects: a saved flag that the schedule ignores.
+
+import test, { after, before, beforeEach } from 'node:test';
+import assert from 'node:assert/strict';
+import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
+import { StoreCore } from '../public/shared/store-core.js';
+import { LocalStore } from '../public/js/local-store.js';
+import { applyChange } from '../public/shared/routes.js';
+import { createApp } from '../src/server.js';
+
+const store = () => {
+  const s = new StoreCore({ saving: true });
+  s.persist = () => {};
+  return s;
+};
+const projectOf = (s, id) => s.snapshot().projects.find((p) => p.id === id);
+
+test('a new project starts visible', () => {
+  const s = store();
+  const id = s.createProject({ name: 'P' });
+  assert.equal(projectOf(s, id).hidden, undefined);
+});
+
+test('the flag can be set and cleared, and nothing else changes', () => {
+  const s = store();
+  const id = s.createProject({ name: 'P', planning: false });
+  const taskId = s.createTask(id, { name: 'T', start: '2026-03-02', duration: 3 });
+  const before = s.snapshot().projects[0].tasks[0];
+  s.updateProject(id, { hidden: true });
+  assert.equal(projectOf(s, id).hidden, true);
+  const during = s.snapshot().projects[0].tasks[0];
+  assert.equal(during.id, taskId);
+  assert.deepEqual(during.computed, before.computed);
+  assert.deepEqual(during.history, before.history, 'hiding is not a change to any task');
+  s.updateProject(id, { hidden: false });
+  assert.equal('hidden' in projectOf(s, id), false);
+});
+
+test('a flag that is not true or false is refused', () => {
+  const s = store();
+  const id = s.createProject({ name: 'P' });
+  for (const value of ['yes', 1, null, {}]) {
+    assert.throws(() => s.updateProject(id, { hidden: value }), /Hidden must be true or false/);
+  }
+  assert.equal(projectOf(s, id).hidden, undefined);
+});
+
+test('export keeps hidden projects and their flag, and import restores it', () => {
+  const s = store();
+  const shown = s.createProject({ name: 'Shown' });
+  const hidden = s.createProject({ name: 'Hidden' });
+  s.updateProject(hidden, { hidden: true });
+  const exported = structuredClone(s.exportAll());
+  assert.equal(exported.projects.length, 2);
+  assert.equal(exported.projects.find((p) => p.id === hidden).hidden, true);
+  assert.equal(exported.projects.find((p) => p.id === shown).hidden, undefined);
+
+  const again = store();
+  again.importAll(exported, 'replace');
+  assert.equal(projectOf(again, hidden).hidden, true);
+  assert.equal(projectOf(again, shown).hidden, undefined);
+});
+
+test('older files without the flag, or with a bad one, load as visible', () => {
+  const s = store();
+  const id = s.createProject({ name: 'P' });
+  s.updateProject(id, { hidden: true });
+  const exported = structuredClone(s.exportAll());
+  delete exported.projects[0].hidden;
+  const older = store();
+  older.importAll(exported, 'replace');
+  assert.equal(projectOf(older, id).hidden, undefined);
+  exported.projects[0].hidden = 'yes';
+  const odd = store();
+  odd.importAll(exported, 'replace');
+  assert.equal(projectOf(odd, id).hidden, undefined);
+});
+
+test('a hidden project\'s cross-project links still move the other project', () => {
+  const s = store();
+  const up = s.createProject({ name: 'Up', planning: false });
+  const down = s.createProject({ name: 'Down', planning: false });
+  const a = s.createTask(up, { name: 'A', start: '2026-03-02', duration: 5 });
+  const b = s.createTask(down, { name: 'B', start: '2026-03-02', duration: 2, deps: [{ taskId: a, type: 'FS', lag: 0 }] });
+  const startOfB = () => s.snapshot().projects.flatMap((p) => p.tasks).find((t) => t.id === b).computed.start;
+  const before = startOfB();
+  s.updateProject(up, { hidden: true });
+  assert.equal(startOfB(), before);
+  assert.equal(s.snapshot().crossLinks.length, 1);
+  s.updateTask(a, { duration: 8 });
+  assert.ok(startOfB() > before, 'B still waits on A');
+});
+
+// ---- local mode (this browser) -------------------------------------------------
+
+function fakeStorage() {
+  const items = new Map();
+  return {
+    getItem: (key) => (items.has(key) ? items.get(key) : null),
+    setItem: (key, value) => items.set(key, value),
+    removeItem: (key) => items.delete(key),
+  };
+}
+
+beforeEach(() => {
+  globalThis.localStorage = fakeStorage();
+});
+
+test('local mode keeps the flag across a reload', () => {
+  const first = new LocalStore();
+  const { body } = applyChange(first, 'POST', '/api/projects', { name: 'P' });
+  const id = body.createdId;
+  applyChange(first, 'PATCH', `/api/projects/${id}`, { hidden: true });
+  const second = new LocalStore();
+  assert.equal(second.snapshot().projects[0].hidden, true);
+  applyChange(second, 'PATCH', `/api/projects/${id}`, { hidden: false });
+  assert.equal(new LocalStore().snapshot().projects[0].hidden, undefined);
+});
+
+// ---- the server ------------------------------------------------------------------
+
+let app;
+let base;
+let dir;
+
+before(async () => {
+  dir = mkdtempSync(join(tmpdir(), 'tracker-hidden-'));
+  app = createApp({ dataFile: join(dir, 'store.json'), password: '', saving: true });
+  await new Promise((done) => app.server.listen(0, '127.0.0.1', done));
+  base = `http://127.0.0.1:${app.server.address().port}`;
+});
+
+after(async () => {
+  await app.close();
+  rmSync(dir, { recursive: true, force: true });
+});
+
+async function send(method, path, body) {
+  const res = await fetch(base + path, {
+    method,
+    headers: { 'Content-Type': 'application/json' },
+    body: body ? JSON.stringify(body) : undefined,
+  });
+  return { status: res.status, json: await res.json() };
+}
+
+test('the server saves the flag to disk and refuses a bad one', async () => {
+  const { json } = await send('POST', '/api/projects', { name: 'Server project' });
+  const id = json.createdId;
+  assert.equal((await send('PATCH', `/api/projects/${id}`, { hidden: true })).status, 200);
+  const disk = JSON.parse(readFileSync(join(dir, 'store.json'), 'utf8'));
+  assert.equal(disk.projects.find((p) => p.id === id).hidden, true);
+  const refused = await send('PATCH', `/api/projects/${id}`, { hidden: 'no' });
+  assert.equal(refused.status, 400);
+  const exported = await (await fetch(`${base}/api/export`)).json();
+  assert.equal(exported.projects.find((p) => p.id === id).hidden, true);
+});
```
