// FEAT-006: each top-level summary (phase) gets its own critical path, measured to the
// phase's own finish over links between its own tasks. Drawing only: float, critical and
// health keep measuring to the project's finish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedule } from '../public/shared/scheduler.js';

const TODAY = '2026-01-05'; // a Monday

const task = (id, fields = {}) => ({
  id, name: id, parentId: null, start: TODAY, duration: 5, milestone: false, manual: false,
  status: 'not_started', progress: 0, deps: [], ...fields,
});
const dep = (taskId, type = 'FS', lag = 0) => ({ taskId, type, lag });
const run = (tasks) => computeSchedule([{ id: 'p', name: 'p', calendar: {}, tasks }], TODAY).tasks;
const driving = (tasks) => [...tasks.values()].filter((t) => t.drivesPhase).map((t) => `${t.id}:${t.drivesPhase}`).sort();

// Design ends well before Build, so nothing in it is on the project's critical path.
const twoPhases = () => [
  task('design'),
  task('req', { parentId: 'design', duration: 5 }),
  task('draw', { parentId: 'design', duration: 10, deps: [dep('req')] }),
  task('quotes', { parentId: 'design', duration: 3 }),
  task('build'),
  task('order', { parentId: 'build', duration: 20, deps: [dep('quotes')] }),
  task('assemble', { parentId: 'build', duration: 15, deps: [dep('order')] }),
  task('paint', { parentId: 'build', duration: 5, deps: [dep('order')] }),
];

test('an earlier phase gets the chain that drives its own finish', () => {
  const tasks = run(twoPhases());
  assert.equal(tasks.get('req').critical, false, 'project float is unchanged');
  assert.equal(tasks.get('draw').critical, false);
  assert.ok(tasks.get('draw').float > 0);
  assert.deepEqual(driving(tasks), ['assemble:build', 'draw:design', 'order:build', 'req:design']);
});

test('a task with float inside its phase is not on its path', () => {
  const tasks = run(twoPhases());
  assert.equal(tasks.get('quotes').drivesPhase, null, 'quotes feeds Build, not Design\'s finish');
  assert.equal(tasks.get('paint').drivesPhase, null);
  assert.equal(tasks.get('quotes').critical, true, 'it is on the project\'s path through Build');
});

test('a phase ending with the project adds nothing beyond the critical path', () => {
  const tasks = run(twoPhases());
  for (const id of ['order', 'assemble']) assert.equal(tasks.get(id).critical, true, id);
  for (const t of tasks.values()) {
    if (t.drivesPhase === 'build') assert.equal(t.critical, true, `${t.id} is on Build's path but not the project's`);
  }
});

test('parallel chains in one phase: only the longer drives it', () => {
  const tasks = run([
    task('ph'),
    task('a1', { parentId: 'ph', duration: 5 }), task('a2', { parentId: 'ph', duration: 5, deps: [dep('a1')] }),
    task('b1', { parentId: 'ph', duration: 3 }), task('b2', { parentId: 'ph', duration: 3, deps: [dep('b1')] }),
    task('later', { duration: 40 }),
  ]);
  assert.deepEqual(driving(tasks), ['a1:ph', 'a2:ph']);
  assert.equal(tasks.get('a2').critical, false, 'the project ends with "later"');
});

test('links leaving the phase don\'t count for it', () => {
  // x feeds the long task in the next phase, so it is critical for the project, but
  // inside its own phase it finishes well before y.
  const tasks = run([
    task('one'),
    task('x', { parentId: 'one', duration: 2 }),
    task('y', { parentId: 'one', duration: 10 }),
    task('two'),
    task('z', { parentId: 'two', duration: 30, deps: [dep('x')] }),
  ]);
  assert.equal(tasks.get('x').critical, true);
  assert.equal(tasks.get('x').drivesPhase, null);
  assert.equal(tasks.get('y').drivesPhase, 'one');
});

test('a summary link from outside the phase is ignored, one inside counts', () => {
  const tasks = run([
    task('pre', { duration: 2 }),
    task('ph', { deps: [dep('pre')] }),
    task('sub', { parentId: 'ph' }),
    task('s1', { parentId: 'sub', duration: 4 }),
    task('s2', { parentId: 'sub', duration: 4, deps: [dep('s1')] }),
    task('t', { parentId: 'ph', duration: 2, deps: [dep('sub')] }),
    task('end', { duration: 60 }),
  ]);
  assert.deepEqual(driving(tasks), ['s1:ph', 's2:ph', 't:ph']);
  assert.equal(tasks.get('pre').drivesPhase, null, 'pre is outside the phase');
});

test('a firm link inside a phase holds its predecessor to the phase\'s path', () => {
  // f is pinned at its start with a firm SS lead on e: e can't slip without breaking it.
  const tasks = run([
    task('ph'),
    task('e', { parentId: 'ph', duration: 2 }),
    task('f', { parentId: 'ph', duration: 2, start: '2026-01-07', deps: [dep('e', 'SS', 2)] }),
    task('g', { parentId: 'ph', duration: 15 }),
    task('end', { duration: 60 }),
  ]);
  assert.equal(tasks.get('g').drivesPhase, 'ph');
  assert.equal(tasks.get('f').drivesPhase, null);
  assert.equal(tasks.get('e').drivesPhase, null);
});

test('a completed task is never on a phase path', () => {
  const tasks = run([
    task('ph'),
    task('done', { parentId: 'ph', duration: 10, status: 'complete', progress: 100 }),
    task('open', { parentId: 'ph', duration: 3 }),
    task('end', { duration: 60 }),
  ]);
  assert.equal(tasks.get('done').drivesPhase, null);
  assert.equal(tasks.get('open').drivesPhase, null, 'open has float to the finish the completed task set');
});

test('tasks outside any phase, and summaries, have no phase', () => {
  const tasks = run(twoPhases().concat(task('loose', { duration: 2 })));
  assert.equal(tasks.get('loose').drivesPhase, null);
  assert.equal(tasks.get('design').drivesPhase, undefined);
});
