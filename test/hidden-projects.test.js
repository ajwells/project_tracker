// Hiding a project from All projects: a saved flag that the schedule ignores.

import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StoreCore } from '../public/shared/store-core.js';
import { LocalStore } from '../public/js/local-store.js';
import { applyChange } from '../public/shared/routes.js';
import { createApp } from '../src/server.js';

const store = () => {
  const s = new StoreCore({ saving: true });
  s.persist = () => {};
  return s;
};
const projectOf = (s, id) => s.snapshot().projects.find((p) => p.id === id);

test('a new project starts visible', () => {
  const s = store();
  const id = s.createProject({ name: 'P' });
  assert.equal(projectOf(s, id).hidden, undefined);
});

test('the flag can be set and cleared, and nothing else changes', () => {
  const s = store();
  const id = s.createProject({ name: 'P', planning: false });
  const taskId = s.createTask(id, { name: 'T', start: '2026-03-02', duration: 3 });
  const before = s.snapshot().projects[0].tasks[0];
  s.updateProject(id, { hidden: true });
  assert.equal(projectOf(s, id).hidden, true);
  const during = s.snapshot().projects[0].tasks[0];
  assert.equal(during.id, taskId);
  assert.deepEqual(during.computed, before.computed);
  assert.deepEqual(during.history, before.history, 'hiding is not a change to any task');
  s.updateProject(id, { hidden: false });
  assert.equal('hidden' in projectOf(s, id), false);
});

test('a flag that is not true or false is refused', () => {
  const s = store();
  const id = s.createProject({ name: 'P' });
  for (const value of ['yes', 1, null, {}]) {
    assert.throws(() => s.updateProject(id, { hidden: value }), /Hidden must be true or false/);
  }
  assert.equal(projectOf(s, id).hidden, undefined);
});

test('export keeps hidden projects and their flag, and import restores it', () => {
  const s = store();
  const shown = s.createProject({ name: 'Shown' });
  const hidden = s.createProject({ name: 'Hidden' });
  s.updateProject(hidden, { hidden: true });
  const exported = structuredClone(s.exportAll());
  assert.equal(exported.projects.length, 2);
  assert.equal(exported.projects.find((p) => p.id === hidden).hidden, true);
  assert.equal(exported.projects.find((p) => p.id === shown).hidden, undefined);

  const again = store();
  again.importAll(exported, 'replace');
  assert.equal(projectOf(again, hidden).hidden, true);
  assert.equal(projectOf(again, shown).hidden, undefined);
});

test('older files without the flag, or with a bad one, load as visible', () => {
  const s = store();
  const id = s.createProject({ name: 'P' });
  s.updateProject(id, { hidden: true });
  const exported = structuredClone(s.exportAll());
  delete exported.projects[0].hidden;
  const older = store();
  older.importAll(exported, 'replace');
  assert.equal(projectOf(older, id).hidden, undefined);
  exported.projects[0].hidden = 'yes';
  const odd = store();
  odd.importAll(exported, 'replace');
  assert.equal(projectOf(odd, id).hidden, undefined);
});

test('a hidden project\'s cross-project links still move the other project', () => {
  const s = store();
  const up = s.createProject({ name: 'Up', planning: false });
  const down = s.createProject({ name: 'Down', planning: false });
  const a = s.createTask(up, { name: 'A', start: '2026-03-02', duration: 5 });
  const b = s.createTask(down, { name: 'B', start: '2026-03-02', duration: 2, deps: [{ taskId: a, type: 'FS', lag: 0 }] });
  const startOfB = () => s.snapshot().projects.flatMap((p) => p.tasks).find((t) => t.id === b).computed.start;
  const before = startOfB();
  s.updateProject(up, { hidden: true });
  assert.equal(startOfB(), before);
  assert.equal(s.snapshot().crossLinks.length, 1);
  s.updateTask(a, { duration: 8 });
  assert.ok(startOfB() > before, 'B still waits on A');
});

// ---- local mode (this browser) -------------------------------------------------

function fakeStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

beforeEach(() => {
  globalThis.localStorage = fakeStorage();
});

test('local mode keeps the flag across a reload', () => {
  const first = new LocalStore();
  const { body } = applyChange(first, 'POST', '/api/projects', { name: 'P' });
  const id = body.createdId;
  applyChange(first, 'PATCH', `/api/projects/${id}`, { hidden: true });
  const second = new LocalStore();
  assert.equal(second.snapshot().projects[0].hidden, true);
  applyChange(second, 'PATCH', `/api/projects/${id}`, { hidden: false });
  assert.equal(new LocalStore().snapshot().projects[0].hidden, undefined);
});

// ---- the server ------------------------------------------------------------------

let app;
let base;
let dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'tracker-hidden-'));
  app = createApp({ dataFile: join(dir, 'store.json'), password: '', saving: true });
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

async function send(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

test('the server saves the flag to disk and refuses a bad one', async () => {
  const { json } = await send('POST', '/api/projects', { name: 'Server project' });
  const id = json.createdId;
  assert.equal((await send('PATCH', `/api/projects/${id}`, { hidden: true })).status, 200);
  const disk = JSON.parse(readFileSync(join(dir, 'store.json'), 'utf8'));
  assert.equal(disk.projects.find((p) => p.id === id).hidden, true);
  const refused = await send('PATCH', `/api/projects/${id}`, { hidden: 'no' });
  assert.equal(refused.status, 400);
  const exported = await (await fetch(`${base}/api/export`)).json();
  assert.equal(exported.projects.find((p) => p.id === id).hidden, true);
});
