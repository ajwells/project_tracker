// What drives a target (FEAT-014, TASK-011): each task's spare days before it would move a
// chosen task's or phase's finish. The scheduler works it out from the same projects the
// server sent, so it agrees with every other date on the page.

import { ctx } from './ctx.js';
import { computeSchedule } from '../shared/scheduler.js';

// Worked out once per copy of the data, target and set of tasks measured.
const cache = new WeakMap();

// { target, finish, spare: Map<id, days> } for `target`, measuring only `within` (a Set of
// task ids) when given; null when the target isn't there (deleted, or none picked).
export function drivesTo(target, within = null) {
  const data = ctx.data;
  if (!target || !data || !ctx.findTask(target)) return null;
  if (!cache.has(data)) cache.set(data, new Map());
  const known = cache.get(data);
  const key = `${target}\u0000${within ? [...within].sort().join(',') : '*'}`;
  if (!known.has(key)) {
    const result = computeSchedule(data.projects, data.today, { firmLeads: !!data.firmLeads, target, within });
    known.set(key, result.cycle ? null : result.drives);
  }
  return known.get(key);
}

// What the picker lists (D-104): milestones by date first, then every phase and task in
// outline order. Each has a label to type or pick; labels that would be the same get the
// task's outline number. `entries` are { task, project, name }.
export function targetOptions(entries) {
  const milestones = entries.filter((e) => e.task.milestone)
    .sort((a, b) => (a.task.computed.end < b.task.computed.end ? -1 : a.task.computed.end > b.task.computed.end ? 1 : 0));
  const rest = entries.filter((e) => !e.task.milestone);
  const ordered = [...milestones, ...rest];
  const count = new Map();
  for (const e of ordered) count.set(e.name, (count.get(e.name) ?? 0) + 1);
  return ordered.map((e) => ({
    id: e.task.id,
    label: count.get(e.name) > 1 ? `${e.name} (${e.task.computed.wbs})` : e.name,
    milestone: !!e.task.milestone,
    date: e.task.computed.end,
  }));
}

// The option a typed name means: its label exactly, then a task named so, then the first
// whose label holds the text. Case doesn't matter.
export function findTarget(options, text, nameOf) {
  const typed = text.trim().toLowerCase();
  if (!typed) return null;
  return options.find((o) => o.label.toLowerCase() === typed)
    ?? options.find((o) => nameOf(o.id).toLowerCase() === typed)
    ?? options.find((o) => o.label.toLowerCase().includes(typed))
    ?? null;
}
