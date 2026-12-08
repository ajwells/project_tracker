// Hiding tasks from a project's charts (FEAT-005, TASK-007): the eye beside a name hides
// it, the chart's dates fit what's left, and a summary reaching further is cut at the edge.
// Hides reach the Timeline, exports and All projects, and last after a reload (FEAT-015).

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';

// Shaped like the CSP V3 plan: a phase whose first task starts well before the rest.
const projects = () => [
  project('proj', [
    task('phase', { start: '2026-11-30', duration: 1 }),
    task('orders', { parentId: 'phase', start: '2026-11-30', duration: 10 }),
    task('crane', { parentId: 'phase', startSet: false, duration: 10, deps: [{ taskId: 'orders', type: 'FS', lag: 2 }] }),
    task('gate', { parentId: 'phase', startSet: false, duration: 0, milestone: true, deps: [{ taskId: 'crane', type: 'FS', lag: 0 }] }),
    task('simo', { parentId: 'phase', startSet: false, duration: 10, deps: [{ taskId: 'gate', type: 'FS', lag: 0 }] }),
    task('flight', { start: '2027-01-20', duration: 8 }),
  ]),
];

const names = (page) => page.$$eval('.pane-labels text[data-task]', (els) => els
  .map((el) => el.getAttribute('data-task')).filter((k) => !k.includes(':')));
const barLeft = (page, id) => page.$eval(`.pane-body rect[data-task="${id}"]`, (el) => Number(el.getAttribute('x')));
const arrows = (page) => page.$$eval('.pane-body polyline', (els) => els.length);
const cutMarks = (page) => page.$$eval('.pane-body text', (els) => els
  .filter((el) => el.textContent === '‹' || el.textContent === '›').map((el) => `${el.textContent}${el.getAttribute('data-task')}`));
const hiddenSelect = (page) => page.$('select[data-action=hidden]');
const hide = async (page, id) => {
  await page.hover('.pane-labels');
  await page.click(`.pane-labels [data-task="hide:${id}"]`);
};
// The export preview's SVG, caught as the page makes it, since the page may not fetch blobs.
const exported = async (page) => {
  await page.evaluate(() => {
    window.__made = [];
    const make = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      window.__made.push(blob);
      return make(blob);
    };
  });
  await page.click('[data-action=export]');
  await page.waitForFunction(() => window.__made.some((b) => b.type.startsWith('image/svg')));
  const svg = await page.evaluate(() => window.__made.findLast((b) => b.type.startsWith('image/svg')).text());
  await page.keyboard.press('Escape');
  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
  return svg;
};

describe('hiding tasks from a project\'s charts', { concurrency: CONCURRENCY }, () => {
  let browser;
  before(async () => { browser = await launchBrowser(); });
  after(() => browser?.close());

  const scenario = (name, hash, body) => test(name, async () => {
    const app = await openApp(browser, { projects: projects(), hash, viewport: { width: 1400, height: 900 } });
    let problems;
    try {
      await body(app.page);
    } finally {
      problems = await app.close();
    }
    assert.deepEqual(problems, []);
  });

  scenario('with nothing hidden the chart is as before: no control, no cut bars', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    assert.deepEqual(await names(page), ['phase', 'orders', 'crane', 'gate', 'simo', 'flight']);
    assert.equal(await hiddenSelect(page), null);
    assert.deepEqual(await cutMarks(page), []);
    assert.equal((await page.$$('.pane-labels [data-task^="hide:"]')).length, 6, 'an eye on every row');
  });

  scenario('the eye hides a task: its row and arrows go, the chart starts later, the summary is cut', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    const before = { crane: await barLeft(page, 'crane'), arrows: await arrows(page) };
    await hide(page, 'orders');
    await soon(async () => assert.deepEqual(await names(page), ['phase', 'crane', 'gate', 'simo', 'flight']));
    assert.equal(await arrows(page), before.arrows - 1, 'the link from the hidden task is dropped');
    assert.ok(await barLeft(page, 'crane') < before.crane - 100, 'the chart starts nearer the first visible task');
    assert.deepEqual(await cutMarks(page), ['‹phase'], 'the phase still starts Nov 30, so it is cut at the left edge');
    assert.match(await page.$eval('.pane-body rect[data-task=phase]', (el) => el.getAttribute('data-tip')), /Nov 30/, 'its tooltip keeps its real dates');
    assert.equal(await page.$eval('select[data-action=hidden] option', (el) => el.textContent), '1 hidden');
  });

  scenario('Show brings back one task, and Show all brings back the rest', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'orders');
    await soon(async () => assert.ok(await hiddenSelect(page)));
    await hide(page, 'flight');
    await soon(async () => assert.equal(await page.$eval('select[data-action=hidden] option', (el) => el.textContent), '2 hidden'));
    await page.select('select[data-action=hidden]', 'flight');
    await soon(async () => assert.ok((await names(page)).includes('flight')));
    assert.ok(!(await names(page)).includes('orders'));
    await page.select('select[data-action=hidden]', '*');
    await soon(async () => assert.equal(await hiddenSelect(page), null));
    assert.deepEqual(await names(page), ['phase', 'orders', 'crane', 'gate', 'simo', 'flight']);
    assert.deepEqual(await cutMarks(page), []);
  });

  scenario('hiding a summary hides everything under it, and the export says how many', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'phase');
    await soon(async () => assert.deepEqual(await names(page), ['flight']));
    const svg = await exported(page);
    assert.match(svg, />5 tasks hidden</);
    assert.doesNotMatch(svg, />orders</);
  });

  scenario('the export leaves hidden tasks out, cuts the summary, and has no eyes', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'orders');
    await soon(async () => assert.ok(await hiddenSelect(page)));
    const svg = await exported(page);
    assert.doesNotMatch(svg, />orders</);
    assert.match(svg, />1 task hidden</);
    assert.match(svg, />‹</);
    assert.doesNotMatch(svg, /data-hide/);
  });

  scenario('hides reach the Timeline and All projects, and last after a reload', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'orders');
    await soon(async () => assert.ok(await hiddenSelect(page)));

    await page.evaluate(() => { location.hash = '#/p/proj/timeline'; });
    await page.waitForSelector('.chart-card svg');
    await pressText(page, '.seg button', 'All tasks');
    await soon(async () => assert.ok(await page.$('.chart-card [data-task=crane]')));
    assert.equal(await page.$('.chart-card [data-task=orders]'), null);
    assert.ok(await hiddenSelect(page), 'the Timeline offers Show too');

    await page.evaluate(() => { location.hash = '#/portfolio/gantt'; });
    await page.waitForSelector('.pane-body');
    await pressText(page, '.seg button', 'All tasks');
    await soon(async () => assert.ok(await page.$('.pane-body rect[data-task=crane]')));
    assert.equal(await page.$('.pane-body rect[data-task=orders]'), null, 'one list for every chart (D-087)');

    await page.reload();
    await page.evaluate(() => { location.hash = '#/p/proj/gantt'; });
    await page.waitForSelector('.pane-body');
    await soon(async () => assert.ok((await names(page)).includes('crane')));
    assert.ok(!(await names(page)).includes('orders'), 'kept after a reload (D-090)');
    assert.ok(await hiddenSelect(page));
  });

  scenario('a key-items Timeline cuts a phase whose early task is hidden', '#/p/proj/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'orders');
    await soon(async () => assert.ok(await hiddenSelect(page)));
    await page.evaluate(() => { location.hash = '#/p/proj/timeline'; });
    await page.waitForSelector('.chart-card svg');
    await soon(async () => assert.match(await page.$eval('.chart-card', (el) => el.textContent), /‹ phase/));
  });
});
