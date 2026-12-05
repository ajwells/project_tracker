// Milestones that last several days (FEAT-010). A milestone with an Ends date runs from its
// date to its Ends date and schedules like a task: links use its start and its end, and when
// the work before it slips it moves and keeps its length. With no Ends date it's the usual
// one-day milestone, exactly as before.

import test from 'node:test';
import assert from 'node:assert/strict';
import { isRangedMilestone } from '../public/shared/scheduler.js';
import { HttpError, StoreCore } from '../public/shared/store-core.js';
import { describeDep } from '../public/js/util.js';

function setup() {
  const store = new StoreCore();
  const projectId = store.createProject({ name: 'Range upgrade', planning: false });
  // Build runs Mon Nov 30 to Fri Dec 4 (5 working days).
  const build = store.createTask(projectId, { name: 'Range build', start: '2026-11-30', duration: 5 });
  const open = store.createTask(projectId, { name: 'Range open days', milestone: true, startSet: false, deps: [{ taskId: build, type: 'FS', lag: 0 }] });
  const find = (id) => store.snapshot().projects.flatMap((p) => p.tasks).find((t) => t.id === id);
  return { store, projectId, build, open, find };
}
const refused = (fn, pattern) => assert.throws(fn, (e) => e instanceof HttpError && e.status === 400 && pattern.test(e.message));
const dates = (t) => [t.computed.start, t.computed.end, t.computed.duration];

test('a milestone with no Ends date is a one-day milestone, as before', () => {
  const { find, open } = setup();
  // A one-day milestone sits at the end of the day its predecessor finishes.
  assert.deepEqual(dates(find(open)), ['2026-12-04', '2026-12-04', 0]);
  assert.equal(isRangedMilestone(find(open)), false);
});

test('an Ends date makes it last from its date to its Ends date, and links treat it like a task', () => {
  const { store, find, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  // Like a task after its predecessor: it starts the next working day and keeps three days.
  assert.equal(find(open).duration, 3);
  assert.equal(isRangedMilestone(find(open)), true);
  assert.deepEqual(dates(find(open)), ['2026-12-07', '2026-12-09', 3]);
});

test('when the work before it slips, it moves and keeps its length', () => {
  const { store, find, build, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  store.updateTask(build, { duration: 7 }); // two more days
  assert.deepEqual(dates(find(open)), ['2026-12-09', '2026-12-11', 3]);
});

test('set by hand, it holds its dates and shows a conflict instead', () => {
  const { store, find, build, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  store.updateTask(open, { manual: true });
  store.updateTask(build, { duration: 7 });
  assert.deepEqual(dates(find(open)), ['2026-12-07', '2026-12-09', 3]);
  assert.deepEqual(find(open).computed.conflicts, [build]);
});

test('work after it waits for its end', () => {
  const { store, projectId, find, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  const next = store.createTask(projectId, { name: 'Training', startSet: false, duration: 2, deps: [{ taskId: open, type: 'FS', lag: 0 }] });
  assert.deepEqual(dates(find(next)), ['2026-12-10', '2026-12-11', 2]);
});

test('clearing Ends, or ending on its own day, makes it a one-day milestone again', () => {
  const { store, find, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  store.updateTask(open, { end: '' });
  assert.equal(find(open).duration, 0);
  assert.deepEqual(dates(find(open)), ['2026-12-04', '2026-12-04', 0]);
  store.updateTask(open, { end: '2026-12-04' });
  assert.equal(find(open).duration, 0);
});

test('an Ends date before its date is refused', () => {
  const { store, find, open } = setup();
  refused(() => store.updateTask(open, { end: '2026-12-01' }), /Ends cannot be before/);
  assert.equal(find(open).duration, 0);
});

test('counted in calendar days, a range can take in a weekend', () => {
  const { store, find, open } = setup();
  store.updateTask(open, { durationUnit: 'calendar' });
  // The link still waits for the next working day (Mon Dec 7); the range then counts
  // every day through to Sunday: 7, where working days would make it 5.
  store.updateTask(open, { end: '2026-12-13' });
  assert.deepEqual(dates(find(open)), ['2026-12-07', '2026-12-13', 7]);
});

test("an Ends date on a one-day milestone's own day, or the day after it sits, leaves it one day", () => {
  const { store, find, open } = setup();
  store.updateTask(open, { end: '2026-12-04' }); // its date: still one day
  assert.deepEqual(dates(find(open)), ['2026-12-04', '2026-12-04', 0]);
  store.updateTask(open, { end: '2026-12-07' }); // only one day once it starts after the build
  assert.deepEqual(dates(find(open)), ['2026-12-04', '2026-12-04', 0]);
});

test('export and import keep its length; files from before load as one-day milestones', () => {
  const { store, find, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  const file = JSON.parse(JSON.stringify(store.exportAll()));
  const copy = new StoreCore();
  copy.importAll(file, 'replace');
  const back = copy.snapshot().projects[0].tasks.find((t) => t.id === open);
  assert.deepEqual([back.milestone, back.duration, back.computed.end], [true, 3, '2026-12-09']);

  const old = JSON.parse(JSON.stringify(file));
  const raw = old.projects[0].tasks.find((t) => t.id === open);
  delete raw.duration;
  const before = new StoreCore();
  before.importAll(old, 'replace');
  assert.equal(before.snapshot().projects[0].tasks.find((t) => t.id === open).duration, 0);
  // A one-day length in a file is just a milestone.
  raw.duration = 1;
  before.importAll(old, 'replace');
  assert.equal(before.snapshot().projects[0].tasks.find((t) => t.id === open).duration, 0);
  assert.equal(find(open).duration, 3);
});

test('unticking Milestone keeps its length as a task', () => {
  const { store, find, open } = setup();
  store.updateTask(open, { end: '2026-12-09' });
  store.updateTask(open, { milestone: false });
  assert.deepEqual([find(open).milestone, find(open).duration], [false, 3]);
  store.updateTask(open, { milestone: true });
  assert.equal(find(open).duration, 0, 'ticked again, a one-day milestone');
});

test("links to and from it are worded like a task's; a one-day milestone's as before", () => {
  const build = { name: 'Range build', milestone: false, duration: 5 };
  const ranged = { name: 'Open days', milestone: true, duration: 3 };
  const point = { name: 'Gate', milestone: true, duration: 0 };
  const fs = { type: 'FS', lag: 0 };
  assert.equal(describeDep(fs, ranged, build), '"Open days" starts after "Range build" finishes.');
  assert.equal(describeDep(fs, build, ranged), '"Range build" starts after "Open days" finishes.');
  assert.equal(describeDep(fs, point, build), '"Gate" falls no earlier than "Range build" finishes.');
  assert.equal(describeDep(fs, build, point), '"Range build" starts after "Gate" is reached.');
});
