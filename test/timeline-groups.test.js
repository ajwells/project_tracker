// FEAT-007: the Timeline's bars below the band go by phase. Each top-level summary (phase)
// makes a group in task-list order: its own bar first on a row of its own, then its tasks
// packed by date, with a faint line before the next group. Tasks under no phase share an
// "Other" group at the end. A group with nothing to show is left out, with its line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedule } from '../public/shared/scheduler.js';

// The chart modules measure text with a canvas when they load; the layout itself only
// needs the measurer it's given, so a stand-in is enough here.
globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }), addEventListener() {} };
const { layoutTimeline, phaseSections, portfolioGroups, projectGroups } = await import('../public/js/chart/timeline.js');
const { PALETTES } = await import('../public/js/chart/core.js');

const TODAY = '2026-12-03';
const task = (id, fields = {}) => ({
  id, name: id, parentId: null, start: '2026-12-01', duration: 3, milestone: false, manual: false,
  status: 'not_started', progress: 0, deps: [], ...fields,
});
// Projects as the app holds them: each task carries its computed dates.
const stateOf = (...projects) => {
  const computed = computeSchedule(projects.map((p) => ({ calendar: {}, color: 'blue', ...p })), TODAY).tasks;
  return { today: TODAY, projects: projects.map((p) => ({ color: 'blue', ...p, tasks: p.tasks.map((t) => ({ ...t, computed: computed.get(t.id) })) })) };
};

// Build is listed first but starts after Design, so task-list order and date order disagree.
const twoPhases = () => ({
  id: 'p', name: 'Plan', tasks: [
    task('build', { name: 'Build' }),
    task('order', { name: 'Order parts', parentId: 'build', start: '2026-12-16', duration: 10, onTimeline: true }),
    task('assemble', { name: 'Assemble', parentId: 'build', start: '2027-01-11', duration: 10, onTimeline: true }),
    task('design', { name: 'Design' }),
    task('draw', { name: 'Drawings', parentId: 'design', start: '2026-12-14', duration: 5, onTimeline: true }),
    task('quotes', { name: 'Quotes', parentId: 'design', start: '2026-12-21', duration: 3 }),
    task('gate', { name: 'Gate', parentId: 'design', start: '2026-12-28', duration: 0, milestone: true }),
    task('survey', { name: 'Site survey', start: '2026-11-30', duration: 2, onTimeline: true }),
  ],
});

const text = { width: (s, size) => s.length * size * 0.55, truncate: (s) => s };
const layout = (groups, extra = {}) => layoutTimeline({ groups, pal: PALETTES.light, text, width: 1200, today: TODAY, ...extra });
const color = () => '#2a78d6';
// Each task bar's top, and the phase dividers' heights, from the drawing.
const barTops = (out) => new Map(out.primitives.filter((p) => p.t === 'rect' && p.task && !p.selected && !p.name?.startsWith('Progress') && !p.conflict).map((p) => [p.task, p.y]));
const dividers = (out) => out.primitives.filter((p) => p.name === 'Phase divider').map((p) => p.y1);
const phaseNames = (out) => out.primitives.filter((p) => p.name?.startsWith('Phase: ')).map((p) => p.s);

test('items carry their phase, and groups list the phases in task-list order', () => {
  const state = stateOf(twoPhases());
  const [group] = projectGroups(state.projects[0], 'key', color, state);
  assert.deepEqual(group.phases, [{ id: 'build', label: 'Build' }, { id: 'design', label: 'Design' }]);
  const of = Object.fromEntries(group.items.map((i) => [i.key, `${i.phase}${i.lead ? '*' : ''}`]));
  assert.deepEqual(of, { build: 'build*', order: 'build', assemble: 'build', design: 'design*', draw: 'design', gate: 'design', survey: 'null' });
});

test('sections: each phase led by its bar, tasks by date, then Other', () => {
  const state = stateOf(twoPhases());
  const [group] = projectGroups(state.projects[0], 'all', color, state);
  const sections = phaseSections(group).map((s) => [s.label, s.lead?.key ?? null, s.bars.map((b) => b.key)]);
  assert.deepEqual(sections, [
    ['Build', null, ['order', 'assemble']],
    ['Design', null, ['draw', 'quotes']],
    ['Other', null, ['survey']],
  ]);
});

test('key items: phase bar on its own row, its tasks below, next phase only after a line', () => {
  const state = stateOf(twoPhases());
  const out = layout(projectGroups(state.projects[0], 'key', color, state));
  const y = barTops(out);
  const lines = dividers(out);
  assert.equal(lines.length, 2, 'a line before Design and before Other');
  assert.ok(y.get('build') < y.get('order'), 'the phase bar comes first');
  assert.ok(y.get('order') < lines[0] && y.get('assemble') < lines[0], 'Build\'s tasks stay above the line');
  assert.ok(lines[0] < y.get('design') && y.get('design') < y.get('draw') && y.get('draw') < lines[1], 'Design follows the line, its bar first');
  assert.ok(lines[1] < y.get('survey'), 'the loose task is in Other, at the end');
  assert.equal(y.get('order'), y.get('assemble'), 'tasks in a phase still share rows by date');
  assert.deepEqual(phaseNames(out), ['Other'], 'phases with bars need no name; Other has one');
  assert.ok(!y.has('gate'), 'milestones stay above the band');
});

test('all tasks: a small name starts each phase instead of its bar', () => {
  const state = stateOf(twoPhases());
  const out = layout(projectGroups(state.projects[0], 'all', color, state));
  assert.deepEqual(phaseNames(out), ['Build', 'Design', 'Other']);
  const y = barTops(out);
  assert.ok(!y.has('build') && !y.has('design'));
  const [l1, l2] = dividers(out);
  assert.ok(y.get('assemble') < l1 && l1 < y.get('draw') && y.get('quotes') < l2 && l2 < y.get('survey'));
});

test('a project with no phases is drawn as before: one group, no line, no name', () => {
  const state = stateOf({ id: 'p', name: 'Plan', tasks: [task('a'), task('b', { start: '2026-12-10' })] });
  const out = layout(projectGroups(state.projects[0], 'all', color, state));
  assert.deepEqual(dividers(out), []);
  assert.deepEqual(phaseNames(out), []);
  assert.equal(barTops(out).get('a'), barTops(out).get('b'));
});

test('a phase with nothing to show is left out with its line', () => {
  const state = stateOf(twoPhases());
  const [project] = state.projects;
  // Hidden: Build and everything under it.
  const hidden = layout(projectGroups(project, 'key', color, state, new Set(['build'])));
  assert.equal(dividers(hidden).length, 1, 'only the line before Other');
  assert.ok(!barTops(hidden).has('order'));
  // A window ending before Build's first task leaves Build out on All tasks.
  const windowed = layout(projectGroups(project, 'all', color, state), { window: { start: '2026-11-30', end: '2026-12-15' } });
  assert.deepEqual(phaseNames(windowed), ['Design', 'Other']);
  assert.equal(dividers(windowed).length, 1);
  // Hiding a phase's only shown task on All tasks leaves the phase out too.
  const noDesign = layout(projectGroups(project, 'all', color, state, new Set(['draw', 'quotes', 'gate'])));
  assert.deepEqual(phaseNames(noDesign), ['Build', 'Other']);
});

test('the All projects Timeline: each project, then its phases in task-list order', () => {
  const state = stateOf(twoPhases(), { id: 'q', name: 'Second', tasks: [task('ph', { name: 'Phase Q' }), task('qa', { parentId: 'ph', start: '2026-11-25' })] });
  const groups = portfolioGroups(state, 'all', color);
  assert.deepEqual(groups.map((g) => g.phases.map((p) => p.label)), [['Build', 'Design'], ['Phase Q']]);
  const out = layout(groups);
  assert.deepEqual(phaseNames(out), ['Build', 'Design', 'Other', 'Phase Q']);
  const y = barTops(out);
  assert.ok(y.get('survey') < y.get('qa'), 'the second project starts after the first, earlier dates or not');
});

// BUG-016: a bar may start right where the bar before it on a line ends, when that bar's
// label is inside it; a label drawn beside a bar still keeps its room.
const pair = (a, b) => stateOf({ id: 'p', name: 'Plan', calendar: { workWeekends: true }, tasks: [task('a', { name: 'A', ...a }), task('b', { name: 'B', ...b })] });
const JAN_MAR = { start: '2027-01-01', end: '2027-03-31' };
const YEAR = { start: '2027-01-01', end: '2027-12-31' };
const barRects = (out) => new Map(out.primitives.filter((p) => p.t === 'rect' && p.task && p.name === p.task.toUpperCase()).map((p) => [p.task, p]));
const packed = (state, window) => layout(projectGroups(state.projects[0], 'all', color, state), { window });

test('back-to-back tasks share a line, drawn with a gap between them', () => {
  // Long enough for the labels to fit inside: 3 days at Jan–Mar (13 px a day), 10 at Jan–Dec (3 px).
  const state = pair({ start: '2027-01-04', duration: 3 }, { start: '2027-01-07', duration: 3 });
  const year = pair({ start: '2027-01-04', duration: 10 }, { start: '2027-01-14', duration: 10 });
  for (const [s, window] of [[state, JAN_MAR], [year, YEAR]]) {
    const y = barTops(packed(s, window));
    assert.equal(y.get('a'), y.get('b'), `one line on ${window.start} – ${window.end}`);
  }
  const bars = barRects(packed(state, JAN_MAR));
  const gap = bars.get('b').x - (bars.get('a').x + bars.get('a').w);
  assert.ok(gap >= 1.5 && gap <= 2.5, `a 2 px gap between touching bars, got ${gap}`);
});

test('a one-day gap on a year-long range shares a line', () => {
  const state = pair({ start: '2027-01-04', duration: 10 }, { start: '2027-01-15', duration: 10 });
  const y = barTops(packed(state, YEAR));
  assert.equal(y.get('a'), y.get('b'));
});

test('a short bar with its label beside it still pushes the next bar down', () => {
  const state = pair({ start: '2027-01-04', duration: 2 }, { start: '2027-01-06', duration: 10 });
  const out = packed(state, YEAR);
  assert.ok(out.primitives.some((p) => p.t === 'text' && p.task === 'a' && p.s.startsWith('A · ')), 'A\'s label is beside its bar');
  const y = barTops(out);
  assert.ok(y.get('a') < y.get('b'));
});
