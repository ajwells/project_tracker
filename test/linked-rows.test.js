// FEAT-012: other projects' tasks on a project's own Gantt sit right next to the task
// they link with, and can be dragged somewhere else (kept in the browser as "right below
// task X"). These check where projectRows puts them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedule } from '../public/shared/scheduler.js';

// The chart modules measure text with a canvas when they load; a stand-in is enough here.
globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }), addEventListener() {} };
const { projectRows } = await import('../public/js/chart/gantt.js');

const TODAY = '2026-12-03';
const task = (id, fields = {}) => ({
  id, name: id, parentId: null, start: '2026-12-01', duration: 3, milestone: false, manual: false,
  status: 'not_started', progress: 0, deps: [], ...fields,
});
const fs = (taskId) => ({ taskId, type: 'FS', lag: 0 });
const stateOf = (...projects) => {
  const computed = computeSchedule(projects.map((p) => ({ calendar: {}, color: 'blue', ...p })), TODAY).tasks;
  return { today: TODAY, projects: projects.map((p) => ({ color: 'blue', ...p, tasks: p.tasks.map((t) => ({ ...t, computed: computed.get(t.id) })) })) };
};
const color = () => '#000';

// "crane" (other) waits on nothing here; "draw" waits on it. "permit" (other) waits on "assembly".
const plan = () => stateOf(
  { id: 'p', name: 'Plan', tasks: [
    task('phase1', { name: 'Phase 1' }),
    task('draw', { parentId: 'phase1', startSet: false, deps: [fs('crane')] }),
    task('review', { parentId: 'phase1' }),
    task('phase2', { name: 'Phase 2' }),
    task('assembly', { parentId: 'phase2' }),
    task('commission', { parentId: 'phase2' }),
  ] },
  { id: 'o', name: 'Ops', tasks: [
    task('crane'),
    task('permit', { startSet: false, deps: [fs('assembly')] }),
  ] },
);
const keys = (state, places = [], hidden = new Set(), collapsed = new Set()) =>
  projectRows(state.projects[0], state, color, collapsed, hidden, places).rows.map((r) => r.key);

test('a linked task sits above the task that waits on it, and below the task it waits on', () => {
  assert.deepEqual(keys(plan()), ['phase1', 'crane', 'draw', 'review', 'phase2', 'assembly', 'permit', 'commission']);
});

test('the rows keep their label, and are not marked as moved by themselves', () => {
  const s = plan();
  const { rows } = projectRows(s.projects[0], s, color);
  const crane = rows.find((r) => r.key === 'crane');
  assert.equal(crane.label, 'Ops › crane');
  assert.equal(crane.external, true);
  assert.equal(crane.moved, undefined);
  assert.equal(crane.side, 'above');
  assert.equal(rows.find((r) => r.key === 'permit').side, 'below');
});

test('a task linking with several tasks here gets one row, next to the first of them in the chart', () => {
  const s = stateOf(
    { id: 'p', name: 'Plan', tasks: [task('a'), task('b'), task('c', { startSet: false, deps: [fs('x')] })] },
    // x waits on b, and c waits on x: b comes first, so x sits below b.
    { id: 'o', name: 'Ops', tasks: [task('x', { startSet: false, deps: [fs('b')] }), task('y', { startSet: false, deps: [fs('c'), fs('a')] })] },
  );
  assert.deepEqual(keys(s), ['a', 'y', 'b', 'x', 'c']);
});

test('a dragged row goes right below the task it was dropped under, and is marked moved', () => {
  const s = plan();
  const { rows } = projectRows(s.projects[0], s, color, new Set(), new Set(), [{ id: 'permit', after: 'review' }]);
  assert.deepEqual(rows.map((r) => r.key), ['phase1', 'crane', 'draw', 'review', 'permit', 'phase2', 'assembly', 'commission']);
  assert.equal(rows.find((r) => r.key === 'permit').moved, true);
});

test('a dragged row follows its task when the tasks are reordered', () => {
  const s = plan();
  const p = s.projects[0];
  // "review" moved into phase 2, after assembly.
  p.tasks = [p.tasks[0], p.tasks[1], p.tasks[3], p.tasks[4], { ...p.tasks[2], parentId: 'phase2' }, p.tasks[5]];
  assert.deepEqual(keys(s, [{ id: 'crane', after: 'review' }]), ['phase1', 'draw', 'phase2', 'assembly', 'permit', 'review', 'crane', 'commission']);
});

test('rows kept below the same task keep their order, ahead of rows that wait on it', () => {
  assert.deepEqual(keys(plan(), [{ id: 'permit', after: 'assembly' }, { id: 'crane', after: 'assembly' }]),
    ['phase1', 'draw', 'review', 'phase2', 'assembly', 'permit', 'crane', 'commission']);
  assert.deepEqual(keys(plan(), [{ id: 'crane', after: 'assembly' }, { id: 'permit', after: 'assembly' }]),
    ['phase1', 'draw', 'review', 'phase2', 'assembly', 'crane', 'permit', 'commission']);
});

test('a row dragged to the very top stays first', () => {
  assert.deepEqual(keys(plan(), [{ id: 'permit', after: '' }]), ['permit', 'phase1', 'crane', 'draw', 'review', 'phase2', 'assembly', 'commission']);
});

test('if the task it was dropped under is hidden, folded away or gone, the row goes back to its own place', () => {
  const places = [{ id: 'crane', after: 'commission' }];
  assert.deepEqual(keys(plan(), places).slice(-2), ['commission', 'crane']);
  assert.deepEqual(keys(plan(), places, new Set(['commission'])), ['phase1', 'crane', 'draw', 'review', 'phase2', 'assembly', 'permit']);
  assert.deepEqual(keys(plan(), places, new Set(), new Set(['phase2'])), ['phase1', 'crane', 'draw', 'review', 'phase2']);
  const s = plan();
  s.projects[0].tasks = s.projects[0].tasks.filter((t) => t.id !== 'commission');
  const { rows } = projectRows(s.projects[0], s, color, new Set(), new Set(), places);
  assert.equal(rows.find((r) => r.key === 'crane').moved, undefined);
  assert.deepEqual(rows.map((r) => r.key), ['phase1', 'crane', 'draw', 'review', 'phase2', 'assembly', 'permit']);
});

test('places for tasks not on this chart, or listed twice, are ignored', () => {
  assert.deepEqual(keys(plan(), [{ id: 'nope', after: 'draw' }, { id: 'crane', after: 'draw' }, { id: 'crane', after: 'phase1' }]),
    ['phase1', 'draw', 'crane', 'review', 'phase2', 'assembly', 'permit', 'commission']);
});

test('links and their ends are the same wherever the rows go', () => {
  const s = plan();
  const a = projectRows(s.projects[0], s, color);
  const b = projectRows(s.projects[0], s, color, new Set(), new Set(), [{ id: 'crane', after: 'commission' }]);
  assert.deepEqual(b.links, a.links);
  assert.deepEqual(b.rows.map((r) => r.key).sort(), a.rows.map((r) => r.key).sort());
});
