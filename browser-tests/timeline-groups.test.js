// The Timeline grouped by phase (FEAT-007): below the band each phase is a group in
// task-list order, its own bar first and its tasks packed by date under it, with a faint
// line before the next. Tasks under no phase share "Other" at the end. All tasks names each
// phase instead of drawing its bar; All projects goes project by project. A group with
// nothing to show is left out with its line, and exports draw the same thing.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCURRENCY, launchBrowser, openApp, pressText, project, soon, task } from './helpers.js';

// Design comes first in the task list. Build's "prep" starts before anything in Design, so
// packed by date alone it would sit at the top.
const projects = () => [
  project('alpha', [
    task('Design', { start: '2026-12-01', duration: 1 }),
    task('req', { parentId: 'Design', start: '2026-12-02', duration: 5, onTimeline: true }),
    task('draw', { parentId: 'Design', start: '2026-12-09', duration: 8 }),
    task('gate', { parentId: 'Design', start: '2026-12-21', duration: 0, milestone: true }),
    task('Build', { start: '2026-11-25', duration: 1 }),
    task('prep', { parentId: 'Build', start: '2026-11-25', duration: 3, onTimeline: true }),
    task('order', { parentId: 'Build', start: '2026-12-28', duration: 10, onTimeline: true }),
    task('assemble', { parentId: 'Build', start: '2027-01-12', duration: 10 }),
    task('survey', { start: '2026-11-23', duration: 2, onTimeline: true }),
  ]),
  // Like CSP V3: one phase, then a loose task after it.
  project('solo', [
    task('phase1', { name: 'Phase 1', start: '2026-11-30', duration: 1 }),
    task('orders', { parentId: 'phase1', start: '2026-11-30', duration: 10 }),
    task('crane', { parentId: 'phase1', start: '2026-12-16', duration: 10 }),
    task('flight', { start: '2027-01-20', duration: 8, onTimeline: true }),
  ]),
];

// What the Timeline draws below the band, read from an SVG: each task bar's top, the names
// starting groups (text with no task, not on a bar), and the dividers' heights.
const readTimeline = (svg) => {
  const bars = {};
  for (const el of svg.querySelectorAll('rect[data-task]')) {
    const id = el.getAttribute('data-task');
    if (!(id in bars) && Number(el.getAttribute('height')) >= 20) bars[id] = Number(el.getAttribute('y'));
  }
  const band = Math.max(...[...svg.querySelectorAll('rect')].filter((el) => Number(el.getAttribute('height')) === 30).map((el) => Number(el.getAttribute('y'))));
  const labels = [...svg.querySelectorAll('text')]
    .filter((el) => !el.hasAttribute('data-task') && Number(el.getAttribute('y')) > band + 30)
    .map((el) => ({ s: el.textContent, y: Number(el.getAttribute('y')) }));
  const lines = [...svg.querySelectorAll('line')]
    .filter((el) => el.getAttribute('y1') === el.getAttribute('y2'))
    .map((el) => Number(el.getAttribute('y1')));
  return { bars, labels, lines };
};
const onScreen = (page) => page.$eval('.chart-card svg', readTimeline);
const label = (drawn, s) => drawn.labels.find((l) => l.s === s)?.y;
const names = (drawn) => drawn.labels.map((l) => l.s).filter((s) => !/^(Today|Milestones shown above|Nothing to show)$/.test(s));

const setDate = async (page, key, value) => {
  await page.$eval(`input[data-window=${key}]`, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
};
const hide = async (page, id) => {
  await page.hover('.pane-labels');
  await page.click(`.pane-labels [data-task="hide:${id}"]`);
};
// The export preview's SVG, caught as the page makes it, and read the same way.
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
  // Set into the page out of sight, so it can be read like the one on screen.
  await page.evaluate(async () => {
    const text = await window.__made.findLast((b) => b.type.startsWith('image/svg')).text();
    const holder = document.createElement('div');
    holder.id = 'exported';
    holder.hidden = true;
    holder.append(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement);
    document.body.append(holder);
  });
  const drawn = await page.$eval('#exported svg', readTimeline);
  await page.keyboard.press('Escape');
  await soon(async () => assert.equal(await page.$('dialog[open]'), null));
  return drawn;
};

describe('the Timeline grouped by phase', { concurrency: CONCURRENCY }, () => {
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
  const allTasks = async (page) => {
    await pressText(page, '.seg button', 'All tasks');
    await soon(async () => assert.ok(await page.$('.chart-card [data-task=draw]')));
  };

  scenario('key items: each phase in task-list order, its bar first, Other at the end', '#/p/alpha/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    const { bars: y, lines, labels } = await onScreen(page);
    assert.equal(lines.length, 2, 'a line before Build and one before Other');
    assert.ok(y.Design < y.req && y.req < lines[0], 'Design first: its bar, then its task');
    assert.ok(lines[0] < y.Build && y.Build < y.prep && y.prep < lines[1], 'then Build, though prep starts before Design');
    assert.equal(y.prep, y.order, 'a phase\'s tasks share rows by date');
    assert.ok(lines[1] < y.survey, 'the loose task is last');
    assert.deepEqual(labels.map((l) => l.s).filter((s) => s === 'Other'), ['Other']);
    assert.ok(lines[1] < label({ labels }, 'Other') && label({ labels }, 'Other') < y.survey);
    assert.equal(y.gate, undefined, 'the milestone stays above the band');
    assert.ok(await page.$('.chart-card polygon[data-task=gate]'));
  });

  scenario('all tasks: a small phase name starts each group instead of its bar', '#/p/alpha/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    await allTasks(page);
    const drawn = await onScreen(page);
    assert.deepEqual(names(drawn), ['Design', 'Build', 'Other']);
    const { bars: y, lines } = drawn;
    assert.equal(y.Design, undefined);
    assert.ok(label(drawn, 'Design') < y.req && y.draw < lines[0], 'Design\'s tasks under its name, above the line');
    assert.ok(lines[0] < label(drawn, 'Build') && label(drawn, 'Build') < y.prep, 'prep is in Build, below Design');
    assert.ok(y.assemble < lines[1] && lines[1] < y.survey);
  });

  scenario('a one-phase plan like CSP V3: the phase, then Other', '#/p/solo/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    let drawn = await onScreen(page);
    assert.equal(drawn.lines.length, 1);
    assert.ok(drawn.bars.phase1 < drawn.lines[0] && drawn.lines[0] < drawn.bars.flight);
    assert.deepEqual(names(drawn), ['Other']);
    await pressText(page, '.seg button', 'All tasks');
    await soon(async () => assert.ok(await page.$('.chart-card [data-task=crane]')));
    drawn = await onScreen(page);
    assert.deepEqual(names(drawn), ['Phase 1', 'Other']);
    assert.equal(drawn.bars.orders, drawn.bars.crane, 'packed by date in shared rows');
    assert.ok(drawn.bars.crane < drawn.lines[0] && drawn.lines[0] < drawn.bars.flight);
  });

  scenario('All projects: each project, then its phases in task-list order', '#/portfolio/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    await allTasks(page);
    const drawn = await onScreen(page);
    // The legend under the chart repeats the project names; only the groups count here.
    const groups = names(drawn).slice(0, 7);
    assert.deepEqual(groups, ['alpha', 'Design', 'Build', 'Other', 'solo', 'Phase 1', 'Other']);
    const y = drawn.bars;
    assert.ok(y.survey < y.orders, 'solo follows alpha, though its tasks start earlier than some of alpha\'s');
    assert.ok(label(drawn, 'Build') < y.prep && y.draw < label(drawn, 'Build'));
  });

  scenario('a hidden phase is left out with its line', '#/p/alpha/gantt', async (page) => {
    await page.waitForSelector('.pane-body');
    await hide(page, 'Build');
    await soon(async () => assert.ok(await page.$('select[data-action=hidden]')));
    await page.evaluate(() => { location.hash = '#/p/alpha/timeline'; });
    await page.waitForSelector('.chart-card svg');
    await allTasks(page);
    const drawn = await onScreen(page);
    assert.deepEqual(names(drawn), ['Design', 'Other']);
    assert.equal(drawn.lines.length, 1);
    assert.equal(drawn.bars.prep, undefined);
  });

  scenario('a date window leaves out a phase with nothing inside it', '#/p/alpha/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    await allTasks(page);
    // Dec 1 - Dec 20: Design's tasks are in it; Build's prep ends Nov 27, its others start later.
    await setDate(page, 'start', '2026-12-01');
    await setDate(page, 'end', '2026-12-20');
    await soon(async () => assert.deepEqual(names(await onScreen(page)), ['Design']));
    const drawn = await onScreen(page);
    assert.equal(drawn.lines.length, 0, 'no line left over');
    assert.equal(drawn.bars.prep, undefined);
    assert.equal(drawn.bars.survey, undefined);
  });

  scenario('the export draws the same groups', '#/p/alpha/timeline', async (page) => {
    await page.waitForSelector('.chart-card svg');
    await allTasks(page);
    const drawn = await exported(page);
    // Exports carry no task ids, so read the group names and lines.
    const groups = drawn.labels.filter((l) => ['Design', 'Build', 'Other'].includes(l.s));
    assert.deepEqual(groups.map((l) => l.s), ['Design', 'Build', 'Other']);
    assert.equal(drawn.lines.length, 2);
    assert.ok(groups[0].y < drawn.lines[0] && drawn.lines[0] < groups[1].y && groups[1].y < drawn.lines[1] && drawn.lines[1] < groups[2].y);
  });
});
