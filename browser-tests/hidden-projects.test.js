// Hiding projects from All projects (FEAT-008): a project's settings hide it, All projects
// leaves it out of its cards, tiles and charts unless "Show hidden" is ticked (until reload),
// the sidebar keeps it under "Hidden", and its links still move other projects.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCURRENCY, launchBrowser, openApp, pressText, project, savedProjects, soon, task } from './helpers.js';

// Every task ends before the pinned today (Dec 3), so each one is late.
// alpha waits on hush (a link from the hidden project); beta waits on alpha.
const projects = () => [
  project('alpha', [
    task('alpha-one'),
    task('alpha-two', { deps: [{ taskId: 'hush-task', type: 'FS', lag: 0 }] }),
  ]),
  project('beta', [
    task('beta-one'),
    task('beta-two', { deps: [{ taskId: 'alpha-one', type: 'FS', lag: 0 }] }),
  ]),
  { ...project('hush', [task('hush-task')]), hidden: true },
];

const tiles = (page) => page.$$eval('.tiles .tile', (els) => Object.fromEntries(els.map((el) => [el.querySelector('.k').textContent, Number(el.querySelector('.v').textContent)])));
const cards = (page) => page.$$eval('.project-card h2', (els) => els.map((el) => el.textContent));
const subtitle = (page) => page.$eval('.topbar .subtitle', (el) => el.textContent);
const viewText = (page) => page.$eval('.view', (el) => el.textContent);
const ganttRows = (page) => page.$$eval('.pane-labels text[data-task]', (els) => [...new Set(els.map((el) => el.getAttribute('data-task')))]);
// Projects listed in the sidebar, outside and inside the Hidden group.
const sidebar = (page) => page.$eval('.sidebar', (side) => {
  const name = (a) => a.querySelector('.truncate').textContent;
  const all = [...side.querySelectorAll('a.nav-item[href^="#/p/"]')];
  return {
    shown: all.filter((a) => !a.closest('.nav-hidden')).map(name),
    hidden: all.filter((a) => a.closest('.nav-hidden')).map(name),
    summary: side.querySelector('.nav-hidden summary')?.textContent ?? null,
    open: side.querySelector('.nav-hidden')?.open ?? null,
  };
});
const showHidden = '.topbar [name=showHiddenProjects]';

const openSettings = async (page) => {
  await page.waitForSelector('[aria-label="Project settings"]');
  await page.click('[aria-label="Project settings"]');
  await page.waitForSelector('dialog [name=hidden]');
};
const saveSettings = async (page) => {
  await page.click('dialog [data-action=save-project]');
  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
};

describe('hiding projects from All projects', { concurrency: CONCURRENCY }, () => {
  let browser;
  before(async () => { browser = await launchBrowser(); });
  after(() => browser?.close());

  const scenario = (name, hash, body, options = {}) => test(name, async () => {
    const app = await openApp(browser, { projects: projects(), hash, viewport: { width: 1400, height: 900 }, ...options });
    let problems;
    try {
      await app.page.waitForSelector('.view');
      await body(app.page);
    } finally {
      problems = await app.close();
    }
    assert.deepEqual(problems, []);
  });

  scenario('the overview leaves a hidden project out of its cards, tiles and Needs attention', '#/', async (page) => {
    await page.waitForSelector('.project-card');
    assert.deepEqual(await cards(page), ['alpha', 'beta']);
    assert.equal(await subtitle(page), '2 projects');
    const t = await tiles(page);
    assert.equal(t['Active projects'], 2);
    assert.equal(t['Open tasks'], 4);
    assert.equal(t.Late, 4);
    // Only alpha → beta has both ends on show.
    assert.equal(t['Cross-project links'], 1);
    const attention = await page.$eval('.table-wrap', (el) => el.textContent);
    assert.match(attention, /alpha-one/);
    assert.doesNotMatch(attention, /hush/);
  });

  scenario('"Show 1 hidden project" brings it back on every All projects tab, until a reload', '#/', async (page) => {
    await page.waitForSelector(showHidden);
    assert.match(await page.$eval('.topbar label.check', (el) => el.textContent), /Show 1 hidden project/);
    assert.equal(await page.$eval(showHidden, (el) => el.checked), false);
    await page.click(showHidden);
    await soon(async () => assert.deepEqual(await cards(page), ['alpha', 'beta', 'hush']));
    assert.equal(await subtitle(page), '3 projects');
    const t = await tiles(page);
    assert.deepEqual([t['Active projects'], t['Open tasks'], t.Late, t['Cross-project links']], [3, 5, 5, 2]);
    assert.match(await page.$eval('.table-wrap', (el) => el.textContent), /hush-task/);

    await pressText(page, '.tabs a', 'Gantt');
    await soon(async () => assert.ok((await ganttRows(page)).includes('project:hush')));
    await pressText(page, '.tabs a', 'Timeline');
    await soon(async () => assert.match(await viewText(page), /hush/));
    await pressText(page, '.tabs a', 'Links');
    await soon(async () => assert.equal(await page.$eval('.view .section-title h2', (el) => el.textContent), '2 cross-project links'));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(showHidden);
    assert.equal(await page.$eval(showHidden, (el) => el.checked), false);
    await soon(async () => assert.doesNotMatch(await viewText(page), /hush/));
  });

  scenario('the All projects Gantt leaves it out', '#/portfolio/gantt', async (page) => {
    await page.waitForSelector('.pane-labels');
    const rows = await ganttRows(page);
    assert.ok(rows.includes('project:alpha') && rows.includes('project:beta'), rows.join());
    assert.ok(!rows.includes('project:hush') && !rows.includes('hush-task'), rows.join());
    assert.equal(await subtitle(page), '2 projects');
  });

  scenario('the All projects Timeline leaves it out', '#/portfolio/timeline', async (page) => {
    await soon(async () => assert.match(await viewText(page), /alpha/));
    assert.doesNotMatch(await viewText(page), /hush/);
  });

  scenario('the All projects Links leaves out links to it', '#/portfolio/links', async (page) => {
    await soon(async () => assert.equal(await page.$eval('.view .section-title h2', (el) => el.textContent), '1 cross-project link'));
    const text = await viewText(page);
    assert.match(text, /beta-two/);
    assert.doesNotMatch(text, /hush/);
  });

  scenario('the sidebar keeps it in a closed Hidden group that opens its own pages', '#/', async (page) => {
    assert.deepEqual(await sidebar(page), { shown: ['alpha', 'beta'], hidden: ['hush'], summary: 'Hidden (1)', open: false });
    await page.click('.nav-hidden summary');
    await soon(async () => assert.equal((await sidebar(page)).open, true));
    await page.click('.nav-hidden a.nav-item');
    await soon(async () => assert.equal(await page.evaluate(() => location.hash), '#/p/hush/tasks'));
    await soon(async () => assert.match(await viewText(page), /hush-task/));
    assert.equal(await page.$eval('.nav-hidden a.nav-item', (a) => a.getAttribute('aria-current')), 'page');
    // Opened straight from a link, the group shows the page being looked at.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.nav-hidden');
    assert.equal((await sidebar(page)).open, true);
    // Its own charts work as before.
    await pressText(page, '.tabs a', 'Gantt');
    await soon(async () => assert.ok((await ganttRows(page)).includes('hush-task')));
    await pressText(page, '.tabs a', 'Links');
    await soon(async () => assert.match(await viewText(page), /alpha-two/));
  });

  scenario('a link from a hidden project still shows, and still moves, on the waiting project\'s Gantt', '#/p/alpha/gantt', async (page) => {
    await page.waitForSelector('.pane-labels');
    assert.ok((await ganttRows(page)).includes('hush-task'), 'hush-task is an external row');
    const alpha = (await savedProjects(page)).find((p) => p.id === 'alpha');
    assert.ok(alpha.tasks.find((t) => t.id === 'alpha-two').deps.some((d) => d.taskId === 'hush-task'));
    // Both start Nov 2 in the file; alpha-two waits for hush-task to finish.
    const bar = (id) => page.$eval(`.pane-body rect[data-task="${id}"]`, (el) => ({ x: Number(el.getAttribute('x')), w: Number(el.getAttribute('width')) }));
    const hush = await bar('hush-task');
    const two = await bar('alpha-two');
    assert.ok(two.x >= hush.x + hush.w - 1, `alpha-two at ${two.x}, hush-task ends at ${hush.x + hush.w}`);
  });

  for (const saving of [true, false]) {
    scenario(`Project settings hide and unhide a project (${saving ? 'server' : 'this browser'})`, '#/p/beta/tasks', async (page) => {
      await openSettings(page);
      assert.equal(await page.$eval('dialog [name=hidden]', (el) => el.checked), false);
      assert.match(await page.$eval('dialog', (d) => d.textContent), /Hide from All projects/);
      await page.click('dialog [name=hidden]');
      await saveSettings(page);
      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'beta').hidden, true));
      await soon(async () => assert.deepEqual((await sidebar(page)).hidden, ['beta', 'hush']));
      assert.equal((await sidebar(page)).open, true, 'beta is the page being shown');

      await page.click('.nav-item[href="#/"]');
      await soon(async () => assert.deepEqual(await cards(page), ['alpha']));
      assert.equal((await tiles(page))['Cross-project links'], 0);
      assert.match(await page.$eval('.topbar label.check', (el) => el.textContent), /Show 2 hidden projects/);

      await page.click('.nav-hidden a[href^="#/p/beta/"]');
      await openSettings(page);
      assert.equal(await page.$eval('dialog [name=hidden]', (el) => el.checked), true);
      await page.click('dialog [name=hidden]');
      await saveSettings(page);
      await soon(async () => assert.equal((await savedProjects(page)).find((p) => p.id === 'beta').hidden, undefined));
      assert.deepEqual((await sidebar(page)).shown, ['alpha', 'beta']);
      await page.click('.nav-item[href="#/"]');
      await soon(async () => assert.deepEqual(await cards(page), ['alpha', 'beta']));
    }, { saving });
  }

  // BUG-011: with no Hidden group to show, the sidebar printed "null" in its place.
  const strayText = (page) => page.$eval('.sidebar', (side) => [...side.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()).map((n) => n.textContent));
  scenario('with no hidden project the sidebar has no Hidden group and no stray text', '#/p/hush/tasks', async (page) => {
    await page.waitForSelector('.nav-hidden');
    assert.deepEqual(await strayText(page), []);
    // Unhide the only hidden project: the group goes, and nothing is left in its place.
    await openSettings(page);
    await page.click('dialog [name=hidden]');
    await saveSettings(page);
    await soon(async () => assert.equal(await page.$('.nav-hidden'), null));
    assert.deepEqual(await strayText(page), []);
    assert.doesNotMatch(await page.$eval('.sidebar', (el) => el.textContent), /null/);
  });

  test('with nothing hidden there is no Show hidden box and no Hidden group', async () => {
    const app = await openApp(browser, { projects: projects().slice(0, 2), hash: '#/' });
    try {
      await app.page.waitForSelector('.project-card');
      assert.equal(await app.page.$(showHidden), null);
      assert.equal(await app.page.$('.nav-hidden'), null);
    } finally {
      assert.deepEqual(await app.close(), []);
    }
  });
});
