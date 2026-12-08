// What drives a target (FEAT-014, TASK-011): each task's spare days before it would move a
// chosen task's or phase's finish, across projects, by the same steps as a phase's path.
// The test of truth is brute force, as for float: slip the task by its spare days and
// nothing about the target changes; one day more and it does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedule, makeCalendar, toDayNumber, toIso } from '../public/shared/scheduler.js';

// By the standard definition, as in test/critical-path.test.js. Firm leads still have a
// known float problem (BUG-017, case 2), which this draws on too.
const STANDARD = { firmLeads: false };
const TODAY = '2026-01-05'; // a Monday
const TYPES = ['FS', 'SS', 'FF', 'SF'];
const LAGS = [-60, -45, -30, -20, -10, -5, -1, 0, 1, 5, 10, 20, 30, 45, 60];

const task = (id, fields = {}) => ({
  id, name: id, parentId: null, start: '2026-06-01', duration: 5, milestone: false, manual: false,
  status: 'not_started', progress: 0, deps: [], ...fields,
});
const dep = (taskId, type = 'FS', lag = 0) => ({ taskId, type, lag });
const project = (id, tasks, calendar = {}) => ({ id, name: id, calendar, tasks });
const drives = (projects, target, within) => computeSchedule(projects, TODAY, { ...STANDARD, target, within }).drives;
const spares = (projects, target, ids, within) => {
  const { spare } = drives(projects, target, within);
  return Object.fromEntries(ids.map((id) => [id, spare.has(id) ? spare.get(id) : null]));
};

// ---- hand-worked examples ------------------------------------------------------------

// Go-live in ops waits on a chain through two other projects, and on a shorter task.
// unrelated feeds nothing; late ends ops after Go-live, and feeds nothing either.
const portfolio = () => [
  project('design', [
    task('drawings', { duration: 10 }), // Jun 1 to 12
    task('specs', { duration: 3 }), // Jun 1 to 3
  ]),
  project('build', [
    task('review', { startSet: false, duration: 10, deps: [dep('drawings')] }), // Jun 15 to 26
    task('unrelated', { duration: 40 }),
  ]),
  project('ops', [
    task('permit', { duration: 5 }), // Jun 1 to 5
    task('golive', { startSet: false, milestone: true, duration: 0, deps: [dep('review'), dep('permit'), dep('specs')] }),
    task('late', { startSet: false, duration: 20, deps: [dep('golive')] }),
  ]),
];

test('a chain across projects drives the target; the rest have spare days or none', () => {
  const result = drives(portfolio(), 'golive');
  assert.equal(result.target, 'golive');
  assert.equal(result.finish, '2026-06-26');
  // permit can slip from Jun 5 to Jun 26: 15 working days. specs from Jun 3: 17.
  assert.deepEqual(spares(portfolio(), 'golive', ['drawings', 'review', 'golive', 'permit', 'specs', 'unrelated', 'late']),
    { drawings: 0, review: 0, golive: 0, permit: 15, specs: 17, unrelated: null, late: null });
});

test('spare days to a target are not the project\'s float', () => {
  const { tasks, drives: none } = computeSchedule(portfolio(), TODAY, STANDARD);
  assert.equal(none, null, 'nothing without a target');
  // late is on ops' critical path, but comes after Go-live, so it can't move it.
  assert.equal(tasks.get('late').critical, true);
  assert.equal(drives(portfolio(), 'golive').spare.has('late'), false);
  // unrelated has float to build's finish, and nothing to do with Go-live.
  assert.ok(tasks.get('unrelated').float >= 0);
  assert.equal(drives(portfolio(), 'golive').spare.has('unrelated'), false);
});

test('a phase as the target: its subtasks to its finish, and what feeds it from outside', () => {
  const plan = [
    project('p', [
      task('prep', { duration: 4 }), // Jun 1 to 4
      task('phase'),
      task('a', { parentId: 'phase', startSet: false, duration: 5, deps: [dep('prep')] }), // Jun 5 to 11
      task('b', { parentId: 'phase', startSet: false, duration: 10, deps: [dep('a')] }), // Jun 12 to 25
      task('c', { parentId: 'phase', duration: 3 }), // Jun 1 to 3
      task('after', { startSet: false, duration: 30, deps: [dep('phase')] }),
    ]),
  ];
  assert.deepEqual(spares(plan, 'phase', ['prep', 'a', 'b', 'c', 'phase', 'after']),
    { prep: 0, a: 0, b: 0, c: 16, phase: 0, after: null });
});

test('a completed task can\'t move it, nor what feeds only the completed task', () => {
  const plan = [project('p', [
    task('x', { duration: 3 }),
    task('done', { startSet: false, status: 'complete', progress: 100, deps: [dep('x')] }),
    task('t', { startSet: false, deps: [dep('done')] }),
  ])];
  assert.deepEqual(spares(plan, 't', ['x', 'done', 't']), { x: null, done: null, t: 0 });
});

test('a task set by hand holds what feeds it to where it sits', () => {
  const plan = [project('p', [
    task('a', { duration: 5 }), // Jun 1 to 5
    task('fixed', { start: '2026-06-15', duration: 5, deps: [dep('a')] }), // Jun 15 to 19
    task('t', { startSet: false, milestone: true, duration: 0, deps: [dep('fixed')] }),
  ])];
  // a can finish as late as Jun 12 before it breaks its link into fixed.
  assert.deepEqual(spares(plan, 't', ['a', 'fixed', 't']), { a: 5, fixed: 0, t: 0 });
});

test('within measures only the tasks given, as on a project\'s own chart', () => {
  // Without build's review on the chart, drawings has no way to Go-live that counts. Go-live
  // still sits where review puts it, so permit keeps its 15 days.
  const ops = ['permit', 'golive', 'late'];
  assert.deepEqual(spares(portfolio(), 'golive', ['drawings', 'review', 'permit', 'golive'], new Set(ops)),
    { drawings: null, review: null, permit: 15, golive: 0 });
  // With it as a linked row, review drives Go-live, but drawings is still off the chart.
  assert.deepEqual(spares(portfolio(), 'golive', ['drawings', 'review', 'permit', 'golive'], new Set([...ops, 'review'])),
    { drawings: null, review: 0, permit: 15, golive: 0 });
});

test('a summary takes the least spare among its subtasks', () => {
  const plan = [project('p', [
    task('s'),
    task('x', { parentId: 's', duration: 10 }), // Jun 1 to 12
    task('y', { parentId: 's', duration: 2 }), // Jun 1 to 2
    task('t', { startSet: false, milestone: true, duration: 0, deps: [dep('x'), dep('y')] }),
  ])];
  assert.deepEqual(spares(plan, 't', ['s', 'x', 'y']), { s: 0, x: 0, y: 8 });
});

test('different calendars count each task\'s spare on its own', () => {
  const plan = [
    project('weekdays', [task('a', { duration: 5 })]), // Mon Jun 1 to Fri Jun 5
    project('every', [
      task('long', { duration: 14 }), // Jun 1 to 14, every day
      task('t', { startSet: false, milestone: true, duration: 0, deps: [dep('a'), dep('long')] }),
    ], { workWeekends: true }),
  ];
  // a can finish as late as Fri Jun 12 (5 working days on its own calendar)... and Sat
  // Jun 13 and Sun 14 are working days for t, so a could finish Jun 12 and t stays on 14.
  assert.deepEqual(spares(plan, 't', ['a', 'long', 't']), { a: 5, long: 0, t: 0 });
});

test('an unknown target gives nothing', () => {
  assert.equal(drives(portfolio(), 'nope'), null);
});

// ---- brute force on random plans --------------------------------------------------------

function randomSource(seed) {
  let s = seed;
  return (n) => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

// As in test/critical-path.test.js: a random plan using everything a task can be.
function randomPlan(seed, { calendars = [{}], summaries = false, dates = false }) {
  const random = randomSource(seed);
  const projects = calendars.map((calendar, i) => project(`p${i}`, [], calendar));
  const ids = [];
  const link = (id) => dep(id, TYPES[random(4)], LAGS[random(LAGS.length)]);
  if (summaries) for (const p of projects) p.tasks.push(task(`s-${p.id}`));
  const count = 3 + random(7);
  for (let i = 0; i < count; i++) {
    const deps = ids.filter(() => random(3) === 0).map(link);
    if (summaries && random(5) === 0) deps.push(link(`s-${projects[0].id}`));
    const p = projects[random(projects.length)];
    const milestone = random(7) === 0;
    const fields = {
      start: `2026-0${3 + random(6)}-${String(1 + random(27)).padStart(2, '0')}`,
      duration: milestone ? 0 : 1 + random(40),
      milestone,
      deps,
      startSet: random(2) === 0,
      parentId: summaries && random(3) === 0 && !deps.some((d) => d.taskId.startsWith('s-')) ? `s-${p.id}` : null,
    };
    if (dates && !milestone && random(4) === 0) {
      fields.trackBy = 'dates';
      fields.startSet = true;
      fields.finish = toIso(toDayNumber(fields.start) + fields.duration);
    }
    p.tasks.push(task(`t${i}`, fields));
    ids.push(`t${i}`);
  }
  for (const p of projects) {
    if (!p.tasks.some((t) => t.parentId === `s-${p.id}`)) p.tasks = p.tasks.filter((t) => t.id !== `s-${p.id}`);
  }
  const known = new Set(projects.flatMap((p) => p.tasks.map((t) => t.id)));
  for (const t of projects.flatMap((p) => p.tasks)) t.deps = t.deps.filter((d) => known.has(d.taskId));
  return projects;
}

// As in test/critical-path.test.js: 1 to 3 projects of 2 to 4 phases each (BUG-017).
function phasedPlan(seed) {
  const random = randomSource(seed);
  const lags = [-10, -3, -1, 0, 0, 0, 1, 3, 10];
  const projects = [];
  const leaves = [];
  const phases = [];
  const count = 1 + random(3);
  for (let p = 0; p < count; p++) {
    const tasks = [];
    const phaseCount = 2 + random(3);
    for (let k = 0; k < phaseCount; k++) {
      const phase = `p${p}ph${k}`;
      tasks.push(task(phase, { start: '2026-03-02' }));
      phases.push(phase);
      const size = 1 + random(4);
      for (let j = 0; j < size; j++) {
        const id = `${phase}t${j}`;
        const deps = leaves.concat(phases.filter((x) => x !== phase && !x.startsWith(phase))).filter(() => random(4) === 0).slice(0, 3)
          .map((t) => dep(t, TYPES[random(4)], lags[random(lags.length)]));
        const milestone = random(8) === 0;
        tasks.push(task(id, {
          parentId: phase, duration: milestone ? 0 : 1 + random(15), milestone, deps,
          start: `2026-0${3 + random(4)}-${String(1 + random(27)).padStart(2, '0')}`, startSet: random(4) === 0,
        }));
        leaves.push(id);
      }
      if (random(4) === 0 && k > 0) tasks.find((t) => t.id === phase).deps.push(dep(`p${p}ph${k - 1}`, TYPES[random(4)], lags[random(lags.length)]));
    }
    projects.push(project(`p${p}`, tasks, random(3) === 0 ? { workWeekends: true } : {}));
  }
  return projects;
}

const parentsOf = (projects) => new Map(projects.flatMap((p) => p.tasks.map((t) => [t.id, t.parentId])));
// The target's leaves and every leaf that feeds them through links (to a summary: each of
// its subtasks), whose links a slip could break on the way to the target.
function feeding(projects, target) {
  const all = projects.flatMap((p) => p.tasks);
  const parents = parentsOf(projects);
  const isParent = new Set(all.map((t) => t.parentId).filter(Boolean));
  const leavesOf = (id) => (isParent.has(id) ? all.filter((t) => t.parentId === id).flatMap((t) => leavesOf(t.id)) : [id]);
  const depsOf = (id) => {
    const out = [];
    for (let t = id; t; t = parents.get(t)) out.push(...(all.find((x) => x.id === t).deps ?? []));
    return out;
  };
  const set = new Set(leavesOf(target));
  const stack = [...set];
  while (stack.length) {
    for (const d of depsOf(stack.pop())) {
      for (const leaf of leavesOf(d.taskId)) {
        if (!set.has(leaf)) {
          set.add(leaf);
          stack.push(leaf);
        }
      }
    }
  }
  return set;
}

// Checks every open task's spare to `target` against a real slip: by its spare days, the
// target's finish stays and no link into a task feeding the target breaks further; one day
// more and one of them does. A task with no spare listed can't move it at all.
function assertMatchesSlips(projects, target, label) {
  const result = computeSchedule(projects, TODAY, { ...STANDARD, target });
  if (result.cycle) return 0;
  const set = feeding(projects, target);
  const targetEnd = (tasks) => tasks.get(target).end;
  const broken = (tasks, except) => [...set].filter((id) => id !== except).flatMap((id) => {
    const c = tasks.get(id);
    return c.conflicts.map((pred) => `${id}<-${pred}:${c.links.find((l) => l.taskId === pred)?.buffer}`);
  }).sort();
  const shortBy = (list) => list.reduce((sum, entry) => sum - Number(entry.split(':').at(-1)), 0);
  let checked = 0;
  for (const p of projects) {
    const cal = makeCalendar(p.calendar);
    for (const t of p.tasks) {
      const c = result.tasks.get(t.id);
      if (c.isSummary || t.status === 'complete' || t.manual) continue;
      const slipped = (days) => {
        const copy = structuredClone(projects);
        const moved = copy.flatMap((q) => q.tasks).find((x) => x.id === t.id);
        moved.start = toIso(cal.add(toDayNumber(c.start), days));
        moved.startSet = true;
        if (moved.trackBy === 'dates') moved.finish = toIso(cal.add(toDayNumber(c.end), days));
        const tasks = computeSchedule(copy, TODAY, STANDARD).tasks;
        return { start: tasks.get(t.id).start, end: targetEnd(tasks), broken: broken(tasks, t.id) };
      };
      const effect = ({ end, broken: b }) => ({ end, broken: b });
      const now = slipped(0);
      const spare = result.drives.spare.get(t.id);
      const where = `${label}: ${t.id} to ${target}, spare ${spare}`;
      if (spare === undefined) {
        assert.deepEqual(effect(slipped(250)), effect(now), `listed as unable to move the target, but a slip did, ${where}`);
      } else if (spare >= 0) {
        assert.deepEqual(effect(slipped(spare)), effect(now), `slipping by its spare days moved the target or broke a link, ${where}`);
        assert.notDeepEqual(effect(slipped(spare + 1)), effect(now), `one day past its spare did nothing, ${where}`);
      } else {
        assert.ok(now.broken.length > 0, `negative spare with no broken link, ${where}`);
        const at = slipped(spare);
        if (at.start === toIso(cal.add(toDayNumber(c.start), spare))) {
          assert.ok(shortBy(at.broken) < shortBy(now.broken), `coming earlier by its spare mended nothing, ${where}`);
        }
      }
      checked++;
    }
  }
  return checked;
}

// Two targets per plan: the last task, often a long chain's end, and one picked at random,
// which may be a summary (a phase).
function targetsOf(projects, seed) {
  const ids = projects.flatMap((p) => p.tasks.map((t) => t.id));
  return [...new Set([ids.at(-1), ids[randomSource(seed * 7 + 3)(ids.length)]])];
}

for (const [label, options] of [
  ['one project', {}],
  ['two projects', { calendars: [{}, {}] }],
  ['different calendars', { calendars: [{}, { workWeekends: true }] }],
  ['tasks tracked by dates', { calendars: [{}, {}], dates: true }],
  ['summary tasks', { calendars: [{}, {}], summaries: true }],
]) {
  test(`random plans: spare days to a target match real slips, ${label}`, () => {
    let checked = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const plan = randomPlan(seed, options);
      for (const target of targetsOf(plan, seed)) checked += assertMatchesSlips(plan, target, `seed ${seed}`);
    }
    assert.ok(checked > 600, `only ${checked} tasks were checked`);
  });
}

test('random plans with several phases per project: spare days to a phase or task match real slips', () => {
  let checked = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const plan = phasedPlan(seed);
    for (const target of targetsOf(plan, seed)) checked += assertMatchesSlips(plan, target, `phased seed ${seed}`);
  }
  assert.ok(checked > 1000, `only ${checked} tasks were checked`);
});

test('random plans: the project\'s finish as the target gives the same as float', () => {
  // Pointing at the task that ends a one-project plan, spare days are its float, for every
  // task that feeds it.
  let compared = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const plan = randomPlan(seed, {});
    const { tasks } = computeSchedule(plan, TODAY, STANDARD);
    const leaves = plan[0].tasks.filter((t) => !tasks.get(t.id).isSummary);
    const end = leaves.map((t) => tasks.get(t.id).end).sort().at(-1);
    const enders = leaves.filter((t) => tasks.get(t.id).end === end);
    if (enders.length !== 1) continue;
    const { spare } = computeSchedule(plan, TODAY, { ...STANDARD, target: enders[0].id }).drives;
    for (const [id, value] of spare) {
      if (tasks.get(id).float <= 0) assert.ok(value <= 0, `seed ${seed}: ${id} is critical but has ${value} spare`);
      compared++;
    }
  }
  assert.ok(compared > 100, `only ${compared} compared`);
});
