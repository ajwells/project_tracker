// FEAT-013: dragging from a bar's dot lights up only the tasks that can take the new link:
// not the task itself, not one already waiting on it, and not one where the link would
// make a loop (D-082). The check has to agree with what saving accepts.

import test from 'node:test';
import assert from 'node:assert/strict';
import { canLink, linkTargets, quickLink } from '../public/shared/link-check.js';
import { computeSchedule } from '../public/shared/scheduler.js';
import { StoreCore } from '../public/shared/store-core.js';

const task = (id, fields = {}) => ({
  id, name: id, parentId: null, start: '2026-06-01', duration: 5, milestone: false, manual: false,
  status: 'not_started', progress: 0, deps: [], history: [], ...fields,
});
const fs = (taskId) => ({ taskId, type: 'FS', lag: 0 });
const project = (id, tasks) => ({ id, name: id, calendar: {}, tasks });
const sorted = (set) => [...set].sort();

// Drawings -> Review in a phase; Permits waits on Drawings; Ops' Crane waits on Review.
const plan = () => [
  project('p', [
    task('phase', { name: 'Phase' }),
    task('draw', { parentId: 'phase' }),
    task('review', { parentId: 'phase', startSet: false, deps: [fs('draw')] }),
    task('permits', { startSet: false, deps: [fs('draw')] }),
    task('later', { name: 'Later' }),
  ]),
  project('o', [task('crane', { startSet: false, deps: [fs('review')] }), task('free')]),
];

test('leaves out the task itself and tasks already waiting on it', () => {
  const targets = linkTargets(plan(), 'draw');
  assert.equal(targets.has('draw'), false, 'itself');
  assert.equal(targets.has('review'), false, 'already linked from it');
  assert.equal(targets.has('permits'), false, 'already linked from it');
  assert.ok(targets.has('later'));
  assert.ok(targets.has('free'), 'a task in another project');
});

test('leaves out a task whose link would make a loop, through other projects too', () => {
  // Review leads to Crane, so Crane can't come before Review: Review waiting on Crane loops.
  assert.equal(canLink(plan(), 'crane', 'review'), false);
  assert.equal(canLink(plan(), 'crane', 'draw'), false, 'Draw leads to Review leads to Crane');
  assert.equal(canLink(plan(), 'review', 'draw'), false);
  assert.ok(canLink(plan(), 'crane', 'later'));
  assert.ok(canLink(plan(), 'crane', 'permits'));
});

test('a phase: onto it its subtasks wait, and from it the next task waits for all of it', () => {
  // A link onto the phase makes each task in it wait, so nothing that comes after any of
  // them can be the predecessor.
  assert.equal(canLink(plan(), 'crane', 'phase'), false, 'Crane comes after Review, in the phase');
  assert.equal(canLink(plan(), 'draw', 'phase'), false, 'its own subtask');
  assert.ok(canLink(plan(), 'later', 'phase'));
  // From the phase: not onto its own subtasks. Crane already waits on Review, inside it,
  // and can wait on the whole phase too.
  assert.deepEqual(sorted(linkTargets(plan(), 'phase')), ['crane', 'free', 'later', 'permits']);
  // The phase onto a task inside another phase is fine.
  assert.ok(canLink(plan(), 'phase', 'later'));
});

test('an unknown task can take no link and give none', () => {
  assert.equal(linkTargets(plan(), 'nope').size, 0);
  assert.equal(canLink(plan(), 'draw', 'nope'), false);
});

test('the link it makes is finish to start with no lag', () => {
  assert.deepEqual(quickLink('draw'), { taskId: 'draw', type: 'FS', lag: 0 });
});

// Small random plans with phases inside phases, checked pair by pair against saving.
function randomSource(seed) {
  let s = seed;
  return (n) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * n);
  };
}

function randomPlan(seed) {
  const random = randomSource(seed);
  const projects = [project('p0', []), project('p1', [])];
  const all = [];
  const count = 4 + random(8);
  for (let i = 0; i < count; i++) {
    const p = projects[random(2)];
    const parents = p.tasks.filter((t) => !t.milestone);
    const parentId = parents.length && random(3) === 0 ? parents[random(parents.length)].id : null;
    const deps = all.filter(() => random(4) === 0).map((t) => fs(t.id));
    const t = task(`t${i}`, { parentId, deps, startSet: random(2) === 0 });
    p.tasks.push(t);
    all.push(t);
  }
  return projects;
}

test('agrees with saving on every pair of tasks in 150 random plans', () => {
  let plans = 0;
  let pairs = 0;
  for (let seed = 1; plans < 150 && seed < 2000; seed++) {
    const projects = randomPlan(seed);
    if (computeSchedule(projects, '2026-06-01').cycle) continue; // not a plan that could be saved
    plans++;
    const ids = projects.flatMap((p) => p.tasks.map((t) => t.id));
    for (const from of ids) {
      const targets = linkTargets(projects, from);
      for (const to of ids) {
        const found = projects.flatMap((p) => p.tasks).find((t) => t.id === to);
        let saves = to !== from && !found.deps.some((d) => d.taskId === from);
        if (saves) {
          try {
            const store = new StoreCore();
            store.state = { schemaVersion: 1, revision: 1, projects: structuredClone(projects) };
            store.updateTask(to, { deps: [...found.deps, quickLink(from)] });
          } catch {
            saves = false;
          }
        }
        assert.equal(targets.has(to), saves, `seed ${seed}: ${from} -> ${to}`);
        pairs++;
      }
    }
  }
  assert.equal(plans, 150);
  assert.ok(pairs > 3000, `${pairs} pairs`);
});
