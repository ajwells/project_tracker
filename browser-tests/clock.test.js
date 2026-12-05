// The browser tests run on a pinned day (BUG-008): the server and the page must both see
// it, or a test with fixed dates quietly goes back to the real clock and breaks later.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCURRENCY, DEFAULT_TODAY, launchBrowser, openApp, project, task } from './helpers.js';

const projects = () => [project('proj', [task('a')])];
const pageToday = (page) => page.evaluate(() => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
});
const appToday = (page) => page.evaluate(async () => (await import('/js/ctx.js')).ctx.data.today);

describe('the browser tests\' pinned clock', { concurrency: CONCURRENCY }, () => {
  let browser;
  before(async () => { browser = await launchBrowser(); });
  after(() => browser?.close());

  const scenario = (name, options, body) => test(name, async () => {
    const app = await openApp(browser, { projects: projects(), hash: '#/p/proj/tasks', ...options });
    let problems;
    try {
      await app.page.waitForSelector('.task-table, table, [data-task]');
      await body(app.page, app.server);
    } finally {
      problems = await app.close();
    }
    assert.deepEqual(problems, []);
  });

  scenario('the server and the page both see the default day', {}, async (page, server) => {
    assert.equal(await pageToday(page), DEFAULT_TODAY);
    const state = await (await fetch(`${server.url}/api/state`)).json();
    assert.equal(state.today, DEFAULT_TODAY, 'the server');
    assert.equal(await appToday(page), DEFAULT_TODAY, 'the app');
  });

  scenario('a test can pick its own day', { today: '2026-11-23' }, async (page, server) => {
    assert.equal(await pageToday(page), '2026-11-23');
    assert.equal((await (await fetch(`${server.url}/api/state`)).json()).today, '2026-11-23');
  });

  scenario('with nothing saved on the server, the page works out the same day', { saving: false }, async (page) => {
    assert.equal(await appToday(page), DEFAULT_TODAY);
  });

  scenario('only "now" moves: dates built from a value, and time itself, still work', {}, async (page) => {
    const got = await page.evaluate(async () => {
      const fixed = new Date('2030-06-15T12:00:00Z').toISOString();
      const a = Date.now();
      await new Promise((r) => setTimeout(r, 30));
      return { fixed, ticks: Date.now() - a >= 25, isDate: new Date() instanceof Date };
    });
    assert.deepEqual(got, { fixed: '2030-06-15T12:00:00.000Z', ticks: true, isDate: true });
  });
});
