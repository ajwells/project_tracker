// Pure scheduling engine. Runs a forward and backward pass over every task in
// every project at once, so a cross-project dependency behaves like any other.
//
// How a task gets its dates:
//   - Tracked by duration, start not set by hand (startSet === false): follows its
//     links, earlier or later. With no links it stays on its stored start.
//   - Tracked by duration, start set by hand: that date is "start no earlier than".
//     Links can push the task later, and it returns when they move back.
//   - Tracked by dates: the stored start and finish hold, and the duration is
//     whatever they span. A link they break is reported as a conflict.
// A missing startSet means set by hand, so data saved before it existed keeps its dates.
//
// Firm leads differ from the standard meaning of these links. By the standard, every
// link only sets the earliest date. Here a negative SS or SF is a rule both ways: "A
// finishes 30 days before B starts" also means A can't finish later than that. A still
// moves with B, but finishing late is a conflict, and A has no more float than B. The
// FIRM_LEADS setting turns this off.
//
// Days count on a clock. A duration or a lag counts working days by default, on the
// project's calendar. Counting calendar days instead uses a clock with no days off:
//   - A task with a calendar duration runs through weekends and holidays, and can start
//     or finish on one.
//   - A calendar lag lands wherever it lands. A task with a working duration then moves
//     to a working day: forward, or back for a firm lead, which must stay ahead of its rule.

const DAY_MS = 86400000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(iso) {
  if (typeof iso !== 'string') return false;
  const m = ISO_RE.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function toDayNumber(iso) {
  const m = ISO_RE.exec(iso);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS;
}

export function toIso(dayNumber) {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

// A project's working calendar. Its `calendarDays` is what calendar-day durations and lags
// count on: every day, or every day but the holidays when the project asks for that.
export function makeCalendar(calendar = {}) {
  const holidays = new Set((calendar.holidays || []).filter(isValidDate).map(toDayNumber));
  const clock = makeClock(holidays, !!calendar.workWeekends);
  clock.calendarDays = calendar.calendarDaysSkipHolidays && holidays.size
    ? { ...makeClock(holidays, true), calendarUnit: true }
    : EVERY_DAY;
  return clock;
}

function makeClock(holidays, workWeekends) {
  const isWork = (n) => {
    if (holidays.has(n)) return false;
    if (workWeekends) return true;
    const dow = (((n + 4) % 7) + 7) % 7; // day 0 was a Thursday
    return dow !== 0 && dow !== 6;
  };
  const next = (n) => {
    let d = n;
    for (let i = 0; i < 4000 && !isWork(d); i++) d++;
    return d;
  };
  const prev = (n) => {
    let d = n;
    for (let i = 0; i < 4000 && !isWork(d); i++) d--;
    return d;
  };
  // Moves k working days from n. k = 0 snaps forward to a working day.
  const add = (n, k) => {
    if (k === 0) return next(n);
    let d = n;
    let left = Math.abs(k);
    const step = k > 0 ? 1 : -1;
    while (left > 0) {
      d += step;
      if (isWork(d)) left--;
    }
    return d;
  };
  // Working days in the inclusive range [a, b].
  const count = (a, b) => {
    let c = 0;
    for (let d = a; d <= b; d++) if (isWork(d)) c++;
    return c;
  };
  // Signed working-day distance from a to b; 0 when they are the same day.
  const diff = (a, b) => {
    if (a === b) return 0;
    return a < b ? count(a + 1, b) : -count(b + 1, a);
  };
  return { isWork, next, prev, add, count, diff };
}

const EVERY_DAY = { ...makeClock(new Set(), true), calendarUnit: true };

// A milestone that lasts several days (FEAT-010): it has a length, and schedules like a
// task, links included. One with no length is the usual one-day milestone.
export const isRangedMilestone = (task) => !!task.milestone && (task.duration | 0) > 1;
// A one-day milestone: the only kind that sits at the end of the day it lands on.
const isPointMilestone = (task) => !!task.milestone && !isRangedMilestone(task);

// What a task's duration counts on. A one-day milestone has no duration, so it keeps to working days.
export const durationClock = (task, cal) => (task.durationUnit === 'calendar' && !isPointMilestone(task) ? cal.calendarDays : cal);
const lagClock = (dep, cal) => (dep.lagUnit === 'calendar' ? cal.calendarDays : cal);

const spanOf = (task) => (isPointMilestone(task) ? 0 : Math.max(1, task.duration | 0) - 1);

export const isFirmLead = (dep) => (dep.type === 'SS' || dep.type === 'SF') && (dep.lag | 0) < 0;

export const tracksDates = (task) => task.trackBy === 'dates' && !task.milestone && isValidDate(task.finish);

// The days a task tracked by dates spans. At least one, even over a weekend.
export function datesDuration(task, cal) {
  return Math.max(1, durationClock(task, cal).count(toDayNumber(task.start), toDayNumber(task.finish)));
}

// Earliest start the successor can take given one dependency, or for a firm lead the
// start it must keep to. `succ` is { milestone, span, clock }.
function requiredStart(dep, pred, succ, cal, firm = false) {
  const lag = dep.lag | 0;
  const { span, clock } = succ;
  const days = lagClock(dep, cal);
  const land = (day) => (firm ? clock.prev(day) : clock.next(day));
  const startFor = (finish) => clock.add(land(finish), -span);
  switch (dep.type) {
    case 'SS':
      return land(days.add(days.next(pred.start), lag));
    case 'FF':
      return startFor(days.add(days.next(pred.end), lag));
    case 'SF':
      return startFor(days.add(pred.start, lag - 1));
    case 'FS':
    default:
      // A milestone sits at the end of the day it lands on, so it can share the
      // predecessor's last day; a real task starts on the next working day.
      return land(days.add(pred.end, succ.milestone ? lag : 1 + lag));
  }
}

// Latest finish the predecessor can take given a successor's late dates. Working back
// can land off by a little when the days off differ on each clock, so the guess is walked
// against the forward rule itself, to the last day on which the successor would still fit.
// `pred` is { span, clock }. With `predEnd`, where the predecessor finishes now, a link
// already broken is held to asking no more than it does now, rather than than it should.
// `asIs` is the answer without `predEnd`, which is the answer too when the link isn't broken.
function latestFinish(dep, pred, succ, succLate, cal, firm, predEnd, asIs) {
  const lag = dep.lag | 0;
  const { span, clock } = pred;
  const days = lagClock(dep, cal);
  const lateStart = succ.clock.add(succLate, -succ.span);
  const guess = () => {
    switch (dep.type) {
      case 'SS':
        return clock.add(clock.prev(days.add(lateStart, -lag)), span);
      case 'FF':
        return clock.prev(days.add(succLate, -lag));
      case 'SF':
        return clock.add(clock.prev(days.add(succLate, 1 - lag)), span);
      case 'FS':
      default:
        return clock.prev(days.add(lateStart, succ.milestone ? -lag : -1 - lag));
    }
  };
  const need = (end) => requiredStart(dep, { start: clock.add(end, -span), end }, succ, cal, firm);
  const target = predEnd === undefined || firm ? lateStart : Math.max(lateStart, need(predEnd));
  if (target === lateStart && asIs !== undefined) return asIs;
  const fits = (end) => need(end) <= target;
  let finish = guess();
  for (let i = 0; i < 4000 && !fits(finish); i++) finish = clock.add(finish, -1);
  for (let i = 0; i < 4000 && fits(clock.add(finish, 1)); i++) finish = clock.add(finish, 1);
  return finish;
}

/**
 * Computes the schedule for all projects.
 * Returns { tasks: Map<id, computed>, projects: Map<id, rollup>, crossLinks, cycle, drives }.
 * With `target` (a task or summary id), `drives` is { target, finish, spare }: each task's
 * spare days before it would move the target's finish, in its own day unit, for the tasks
 * that could (`within`, a Set of task ids, limits which are measured). Others are left out.
 * `cycle` is a non-empty array of task ids when the dependency graph has a loop,
 * in which case nothing else is populated.
 */
export function computeSchedule(projects, todayIso, { firmLeads = true, target = null, within = null } = {}) {
  const today = toDayNumber(todayIso);
  const isFirm = (dep) => firmLeads && isFirmLead(dep);
  const byId = new Map();
  const children = new Map();
  const calendars = new Map();

  for (const project of projects) {
    calendars.set(project.id, makeCalendar(project.calendar));
    for (const task of project.tasks) byId.set(task.id, { task, project });
  }
  for (const project of projects) {
    for (const task of project.tasks) {
      if (task.parentId && byId.has(task.parentId)) {
        if (!children.has(task.parentId)) children.set(task.parentId, []);
        children.get(task.parentId).push(task.id);
      }
    }
  }

  const isSummary = (id) => children.has(id);
  const parentOf = (id) => {
    const p = byId.get(id).task.parentId;
    return p && byId.has(p) ? p : null;
  };
  const leavesOf = (id) => {
    if (!isSummary(id)) return [id];
    return children.get(id).flatMap(leavesOf);
  };

  // A leaf inherits the dependencies of every summary above it.
  const effectiveDeps = new Map();
  for (const [id, { task }] of byId) {
    if (isSummary(id)) continue;
    const deps = [...(task.deps || [])];
    const seen = new Set([id]);
    for (let p = parentOf(id); p && !seen.has(p); p = parentOf(p)) {
      seen.add(p);
      deps.push(...(byId.get(p).task.deps || []));
    }
    effectiveDeps.set(id, deps.filter((d) => byId.has(d.taskId)));
  }

  // Topological order over: predecessor -> leaf, child -> parent.
  const outgoing = new Map([...byId.keys()].map((id) => [id, []]));
  const indegree = new Map([...byId.keys()].map((id) => [id, 0]));
  const addEdge = (a, b) => {
    outgoing.get(a).push(b);
    indegree.set(b, indegree.get(b) + 1);
  };
  for (const [leaf, deps] of effectiveDeps) for (const dep of deps) addEdge(dep.taskId, leaf);
  for (const [parent, kids] of children) for (const kid of kids) addEdge(kid, parent);

  const queue = [...byId.keys()].filter((id) => indegree.get(id) === 0);
  const order = [];
  while (queue.length) {
    const id = queue.pop();
    order.push(id);
    for (const next of outgoing.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  if (order.length !== byId.size) {
    return {
      cycle: [...byId.keys()].filter((id) => indegree.get(id) > 0),
      tasks: new Map(),
      projects: new Map(),
      crossLinks: [],
      drives: null,
    };
  }

  // Forward pass: one task's dates from those of its predecessors and subtasks (`get`).
  // `pin` puts a leaf at a given start, to see where the tasks after it would go if it
  // slipped there (BUG-001); the schedule itself has none.
  const place = (id, get, pin) => {
    const { task, project } = byId.get(id);
    if (isSummary(id)) {
      const kids = children.get(id).map((k) => get(k));
      return {
        start: Math.min(...kids.map((k) => k.start)),
        end: Math.max(...kids.map((k) => k.end)),
      };
    }
    const cal = calendars.get(project.id);
    const byDates = tracksDates(task);
    const clock = durationClock(task, cal);
    const requested = clock.next(toDayNumber(task.start));
    const span = byDates ? datesDuration(task, cal) - 1 : spanOf(task);
    const pinned = task.manual || task.status === 'complete' || byDates;
    const deps = effectiveDeps.get(id);
    const followsLinks = !pinned && task.startSet === false && deps.length > 0;
    const shape = { milestone: isPointMilestone(task), span, clock };
    const pinnedHere = pin !== undefined;
    let start = pinnedHere ? pin : followsLinks ? -Infinity : requested;
    let driverId = null;
    let linkStart = null;
    const conflicts = [];
    for (const dep of deps) {
      const required = requiredStart(dep, get(dep.taskId), shape, cal, isFirm(dep));
      if (linkStart === null || required > linkStart) linkStart = required;
      if (pinnedHere) continue;
      if (pinned) {
        if (required > start && task.status !== 'complete') conflicts.push(dep.taskId);
      } else if (required > start) {
        start = required;
        driverId = dep.taskId;
      }
    }
    return { start, end: clock.add(start, span), requested, driverId, conflicts, pinned, followsLinks, linkStart, shape };
  };
  const dates = new Map();
  for (const id of order) dates.set(id, place(id, (k) => dates.get(k)));
  const position = new Map(order.map((id, i) => [id, i]));

  // Where the tasks up to `upTo` (in order) would start if `leaf` slipped to `start`.
  // Only what the slip actually moves is worked out again; the rest keeps its dates.
  const slips = new Map();
  const slipTo = (leaf, start, upTo) => {
    const key = `${leaf}\u0000${start}`;
    const known = slips.get(key);
    if (known && known.upTo >= upTo) return known.get;
    const moved = new Map();
    const get = (id) => moved.get(id) ?? dates.get(id);
    moved.set(leaf, place(leaf, get, start));
    for (let i = position.get(leaf) + 1; i <= upTo; i++) {
      const id = order[i];
      const touched = isSummary(id)
        ? children.get(id).some((k) => moved.has(k))
        : effectiveDeps.get(id).some((dep) => moved.has(dep.taskId));
      if (!touched) continue;
      const next = place(id, get);
      const was = dates.get(id);
      if (next.start !== was.start || next.end !== was.end) moved.set(id, next);
    }
    slips.set(key, { upTo, get });
    return get;
  };

  // Leaves each leaf pushes, through links (to a summary: to each of its subtasks).
  const pushes = new Map();
  for (const [leaf, deps] of effectiveDeps) {
    for (const dep of deps) {
      for (const from of leavesOf(dep.taskId)) {
        if (!pushes.has(from)) pushes.set(from, new Set());
        pushes.get(from).add(leaf);
      }
    }
  }
  // Whether `from` pushes `to`, directly or through other tasks. Links only push later
  // in `order`, so the search stops at `to`'s place in it.
  const reachCache = new Map();
  const pushesOn = (from, to) => {
    if (!reachCache.has(from)) reachCache.set(from, new Map());
    const known = reachCache.get(from);
    if (known.has(to)) return known.get(to);
    const limit = position.get(to);
    const seen = new Set();
    const stack = [from];
    let found = false;
    while (stack.length && !found) {
      for (const next of pushes.get(stack.pop()) ?? []) {
        if (next === to) found = true;
        else if (position.get(next) < limit && !seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    known.set(to, found);
    return found;
  };
  // A summary starts with its first subtask, so while another subtask starts by `bound`
  // the summary's start is held there whatever `leaf` does. But a subtask that `leaf`
  // pushes through links moves along when it slips, and stops holding once pushed past
  // `bound` (BUG-001). Returns the latest start, up to `cap`, that `leaf` can slip to while
  // one of `holders` still starts by `bound`; Infinity if one that it can't push does.
  // The dates never change, so the same question always has the same answer: the
  // firm-lead loop and the phase passes ask many of them again. `group` names the holders.
  // With `outside`, `leaf` isn't one of the summary's subtasks but feeds them from outside
  // (BUG-017): it never holds the start itself, so it is measured from its own start.
  const heldCache = new Map();
  const heldUntil = (leaf, holders, group, bound, cap, outside = false) => {
    let at = heldCache;
    for (const k of [group, leaf, bound]) {
      if (!at.has(k)) at.set(k, new Map());
      at = at.get(k);
    }
    if (!at.has(cap)) at.set(cap, findHeldUntil(leaf, holders, bound, cap, outside));
    return at.get(cap);
  };
  const findHeldUntil = (leaf, holders, bound, cap, outside) => {
    // One it can't push holds for good: by `bound`, or by its own start, as then it isn't
    // the first subtask and never becomes it by slipping.
    const settled = outside ? bound : Math.max(bound, dates.get(leaf).start);
    if (holders.some((h) => !pushesOn(leaf, h) && dates.get(h).start <= settled)) return Infinity;
    const pushed = holders.filter((h) => pushesOn(leaf, h) && dates.get(h).start <= bound);
    if (!pushed.length) return -Infinity;
    const { clock } = dates.get(leaf).shape;
    const upTo = Math.max(...pushed.map((h) => position.get(h)));
    const held = (start) => {
      const moved = slipTo(leaf, start, upTo);
      return pushed.some((h) => moved(h).start <= bound);
    };
    const from = outside ? dates.get(leaf).start : Math.max(bound, dates.get(leaf).start);
    if (cap <= from || !held(from)) return from;
    if (held(cap)) return cap;
    // Holders only move later as it slips, so the last day still held is found by halving
    // the days between; the answer is the last working day up to it.
    let lo = from;
    let hi = cap;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (held(mid)) lo = mid;
      else hi = mid;
    }
    const last = clock.prev(lo);
    return last >= from ? last : clock.next(from);
  };

  // Backward pass for float and the critical path.
  const projectEnd = new Map();
  for (const [id, { project }] of byId) {
    if (isSummary(id)) continue;
    const end = dates.get(id).end;
    if (!projectEnd.has(project.id) || end > projectEnd.get(project.id)) projectEnd.set(project.id, end);
  }
  const late = new Map();
  for (const [id, { project }] of byId) if (!isSummary(id)) late.set(id, dates.get(id).shape.clock.prev(projectEnd.get(project.id)));
  // One step of the backward pass: tightens what feeds `id` through its links, from its
  // late finish. Only the tasks in `late` are measured, so the same steps can measure one
  // phase: links to or from tasks outside it are left out. `moved` hears of each task
  // whose late finish or hold this lowers.
  // `hold` is each task's last finish before any of its links asks for more than it does
  // now: the same as its late finish unless a link is already broken (BUG-002).
  // `starts` keeps, for each summary that a start-based link leaves while one of its
  // subtasks holds the summary's start for the others, the latest start that link allows.
  const backwardFrom = (id, late, hold, moved, starts) => {
    if (isSummary(id) || !late.has(id)) return;
    const { project, task } = byId.get(id);
    const d = dates.get(id);
    // A complete task's links are history. A task set by hand or by dates won't move for
    // its links, so a predecessor finishing too late for it breaks a link rather than
    // moving a finish: it is held to where the task actually sits, whatever room or
    // lateness the task itself has, since only moving the task by hand changes that.
    // A task already behind is measured from where it sits too, since a predecessor can
    // slip until it starts pushing the task, and from then on every day is a day worse:
    // that is, past its hold, as days off can leave the first days of a push uncounted
    // by its broken link (BUG-002).
    if (task.status === 'complete') return;
    const succLate = d.pinned ? d.end : late.get(id) >= d.end ? late.get(id) : Math.max(d.end, hold.get(id));
    const succCal = calendars.get(project.id);
    for (const dep of effectiveDeps.get(id)) {
      const startBased = dep.type === 'SS' || dep.type === 'SF';
      const predLeaves = leavesOf(dep.taskId);
      for (const leaf of predLeaves) {
        const predShape = dates.get(leaf).shape;
        let limit = latestFinish(dep, predShape, d.shape, succLate, succCal, isFirm(dep));
        let held = latestFinish(dep, predShape, d.shape, succLate, succCal, isFirm(dep), dates.get(leaf).end, limit);
        // Other subtasks hold the summary's start or finish while this one slips. This
        // takes them to stay put, which isn't so for one linked after this one.
        const holders = predLeaves.filter((l) => l !== leaf);
        if (startBased) {
          // A summary starts with its first subtask, so while another subtask holds
          // the summary's start early enough, this one can't affect the link: until it
          // pushes that subtask past it (BUG-001).
          if (holders.length) {
            const { clock: pc, span: ps } = predShape;
            const bound = pc.add(limit, -ps);
            // What feeds the summary's subtasks is measured against this start too (BUG-017).
            if (!starts.has(dep.taskId) || bound < starts.get(dep.taskId)) {
              starts.set(dep.taskId, bound);
              for (const l of predLeaves) if (late.has(l)) moved(l);
            }
            const until = heldUntil(leaf, holders, dep.taskId, bound, late.has(leaf) ? pc.add(late.get(leaf), -ps) : -Infinity);
            // Held for good: this link never limits it, though a summary above `id` may.
            if (until === Infinity) {
              limit = Infinity;
              held = Infinity;
            } else if (until > -Infinity) limit = Math.max(limit, pc.add(until, ps));
          }
        } else {
          // A summary finishes with its last subtask, so this one can't affect the link
          // until it finishes after the others. That only shows when the link is already
          // broken or behind, since otherwise the last one is held to the same limit.
          const others = holders.map((l) => dates.get(l).end);
          if (others.length) limit = Math.max(limit, Math.max(...others));
          if (others.length) held = Math.max(held, Math.max(...others));
        }
        // The rule above lets a subtask slip while another holds its summary's start. But a
        // slip that reaches the summary from outside, through a link on the summary or into
        // each subtask, moves them all together, and none is left holding. So a predecessor
        // from outside a summary above `id` can slip only while one of the summary's
        // subtasks still starts by the latest start kept for it (BUG-017).
        for (let s = parentOf(id); s; s = parentOf(s)) {
          if (!starts.has(s)) continue;
          const subtasks = leavesOf(s);
          if (subtasks.includes(leaf)) continue;
          const { clock: pc, span: ps } = predShape;
          const until = heldUntil(leaf, subtasks, s, starts.get(s), late.has(leaf) ? pc.add(late.get(leaf), -ps) : -Infinity, true);
          if (until !== Infinity && until > -Infinity) limit = Math.min(limit, pc.add(until, ps));
        }
        if (late.has(leaf) && limit < late.get(leaf)) {
          late.set(leaf, limit);
          moved(leaf);
        }
        // Never below the late finish, which may have allowed for the other subtasks.
        held = Math.max(held, limit);
        if (hold.has(leaf) && held < hold.get(leaf)) {
          hold.set(leaf, held);
          moved(leaf);
        }
      }
    }
  };

  // A task on a firm lead can slip only as far as its predecessor can, since it must
  // stay ahead of wherever the predecessor ends up. Each firm link is filed under the
  // subtasks at both its ends, as a change to either can tighten it.
  const firmLinks = [...byId.keys()].flatMap((id) => (byId.get(id).task.deps || [])
    .filter((dep) => isFirm(dep) && byId.has(dep.taskId))
    .map((dep) => ({ id, dep })));
  const firmLinksAt = new Map();
  for (const link of firmLinks) {
    for (const leaf of new Set([...leavesOf(link.dep.taskId), ...leavesOf(link.id)])) {
      if (!firmLinksAt.has(leaf)) firmLinksAt.set(leaf, []);
      firmLinksAt.get(leaf).push(link);
    }
  }
  // Tightens the tasks on one firm link; `moved` hears of each one it lowers.
  const holdFirmLead = ({ id, dep }, late, moved) => {
    const predLeaves = leavesOf(dep.taskId);
    if (!predLeaves.every((l) => late.has(l))) return;
    const predLate = {
      start: Math.min(...predLeaves.map((l) => dates.get(l).shape.clock.add(late.get(l), -dates.get(l).shape.span))),
      end: Math.max(...predLeaves.map((l) => late.get(l))),
    };
    const cal = calendars.get(byId.get(id).project.id);
    const leaves = leavesOf(id).filter((l) => byId.get(l).task.status !== 'complete' && late.has(l));
    const group = `firm\u0000${leaves.join('\u0000')}`;
    for (const leaf of leaves) {
      const d = dates.get(leaf);
      const latestStart = requiredStart(dep, predLate, d.shape, cal, true);
      // A summary starts with its first subtask, so another one may be holding the rule,
      // until this one pushes it past (BUG-001).
      const others = leaves.filter((l) => l !== leaf);
      let start = latestStart;
      if (dep.type === 'SS' && others.length) {
        const until = heldUntil(leaf, others, group, latestStart, d.shape.clock.add(late.get(leaf), -d.shape.span));
        if (until === Infinity) continue;
        if (until > -Infinity) start = Math.max(start, until);
      }
      const limit = Math.max(d.shape.clock.add(start, d.shape.span), d.end);
      if (limit < late.get(leaf)) {
        late.set(leaf, limit);
        moved(leaf);
      }
    }
  };
  // Tightening a task can tighten what leads to it, and the tasks on firm leads after it,
  // so work from a list of the tasks that have moved until it is empty. The latest in
  // `order` goes first: a firm lead's successor comes after its predecessor, so a group
  // of tasks tied by firm leads settles before the tasks feeding it are worked from, and
  // each is worked out once rather than once per group after it (BUG-014).
  const longestLag = Math.max(0, ...[...effectiveDeps.values()].flat().map((dep) => Math.abs(dep.lag | 0)));
  const settle = (late) => {
    // Starts where late does (its project's finish, or its phase's); only links lower it.
    const hold = new Map(late);
    const starts = new Map();
    const heap = [];
    const queued = new Set();
    const moved = (id) => {
      if (queued.has(id)) return;
      queued.add(id);
      // A max-heap of places in `order`.
      let i = heap.push(position.get(id)) - 1;
      while (i > 0 && heap[(i - 1) >> 1] < heap[i]) {
        [heap[i], heap[(i - 1) >> 1]] = [heap[(i - 1) >> 1], heap[i]];
        i = (i - 1) >> 1;
      }
    };
    const next = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let big = i;
          if (l < heap.length && heap[l] > heap[big]) big = l;
          if (r < heap.length && heap[r] > heap[big]) big = r;
          if (big === i) break;
          [heap[i], heap[big]] = [heap[big], heap[i]];
          i = big;
        }
      }
      const id = order[top];
      queued.delete(id);
      return id;
    };
    for (const id of late.keys()) moved(id);
    // A task joins the list again only when its late finish or hold drops by a day or
    // more, and neither falls below its successors' own dates less a link's lag, however
    // links loop back on each other. So this ends; the budget only guards against a
    // mistake, from the plan's span and its longest lag, with room for days off.
    let lowest = Infinity;
    let highest = -Infinity;
    for (const [id, value] of late) {
      lowest = Math.min(lowest, dates.get(id).start);
      highest = Math.max(highest, value);
    }
    const budget = late.size * (1 + 2 * (highest - lowest + 4 * longestLag + 30));
    for (let steps = 0; heap.length && steps < budget; steps++) {
      const id = next();
      backwardFrom(id, late, hold, moved, starts);
      for (const link of firmLinksAt.get(id) ?? []) holdFirmLead(link, late, moved);
    }
  };
  settle(late);

  // Each top-level summary (a phase) gets its own critical path: the same pass, run to the
  // phase's finish over links between its own tasks only. It changes no float or health;
  // it only says which phase's finish a task drives, for the Gantt to draw (FEAT-006).
  const phaseOf = (id) => {
    let top = id;
    for (let p = parentOf(top), seen = 0; p && seen <= byId.size; p = parentOf(p), seen++) top = p;
    return top !== id && isSummary(top) ? top : null;
  };
  const phaseLate = new Map();
  for (const [phase] of children) {
    if (parentOf(phase)) continue;
    const leaves = leavesOf(phase);
    const end = Math.max(...leaves.map((l) => dates.get(l).end));
    const own = new Map(leaves.map((l) => [l, dates.get(l).shape.clock.prev(end)]));
    settle(own);
    for (const [leaf, value] of own) phaseLate.set(leaf, value);
  }

  // What drives a target's finish (FEAT-014, TASK-011): the same pass as a phase's path,
  // run to the target's finish over the tasks that feed it, in any project. With
  // `within`, only those tasks are measured (a project's own chart: its tasks and the
  // other projects' rows on it, D-105).
  const drives = target && byId.has(target) ? spareTo(target, within) : null;
  function spareTo(targetId, inside) {
    const allowed = (leaf) => {
      if (!inside) return true;
      for (let t = leaf, seen = 0; t && seen <= byId.size; t = parentOf(t), seen++) if (inside.has(t)) return true;
      return false;
    };
    const ends = new Set(leavesOf(targetId));
    const finish = Math.max(...[...ends].map((l) => dates.get(l).end));
    // Every leaf that pushes one of the target's, directly or through other tasks.
    const pushedBy = new Map();
    for (const [from, tos] of pushes) {
      for (const to of tos) {
        if (!pushedBy.has(to)) pushedBy.set(to, []);
        pushedBy.get(to).push(from);
      }
    }
    const feeds = new Set(ends);
    const stack = [...ends];
    while (stack.length) {
      for (const from of pushedBy.get(stack.pop()) ?? []) {
        if (feeds.has(from) || !allowed(from)) continue;
        feeds.add(from);
        stack.push(from);
      }
    }
    // A task whose slip can't reach the target through a link that counts (one into a
    // completed task, or one a summary's other subtask holds for good) is never limited.
    // Such a task starts at a far-off finish and keeps one worked out from it, so the pass
    // is run from two far-off finishes: whatever changes with them can't move the target.
    let highest = finish;
    let room = 60;
    for (const leaf of feeds) {
      const d = dates.get(leaf);
      highest = Math.max(highest, d.end);
      room += 3 * (d.end - d.start + 1) + 6 * Math.max(0, ...effectiveDeps.get(leaf).map((dep) => Math.abs(dep.lag | 0)));
    }
    const pass = (far) => {
      const late = new Map([...feeds].map((leaf) => [leaf, ends.has(leaf) ? dates.get(leaf).shape.clock.prev(finish) : far]));
      settle(late);
      return late;
    };
    const near = pass(highest + room);
    const further = pass(highest + 2 * room);
    const spare = new Map();
    for (const leaf of feeds) {
      const d = dates.get(leaf);
      if (byId.get(leaf).task.status === 'complete' || near.get(leaf) !== further.get(leaf)) continue;
      const lateFinish = near.get(leaf);
      const { clock } = d.shape;
      spare.set(leaf, lateFinish >= d.end ? clock.count(d.end, lateFinish) - 1 : -(clock.count(lateFinish, d.end) - 1));
    }
    // A summary: the least spare among its subtasks that could move the target.
    for (const id of byId.keys()) {
      if (!isSummary(id)) continue;
      const values = leavesOf(id).filter((l) => spare.has(l)).map((l) => spare.get(l));
      if (values.length) spare.set(id, Math.min(...values));
    }
    return { target: targetId, finish: toIso(finish), spare };
  }

  // Working days can't measure a task that runs through days off, so a calendar duration
  // or lag means a link's buffer is in calendar days.
  const bufferClock = (dep, id) => {
    const cal = calendars.get(byId.get(id).project.id);
    const calendarDays = dep.lagUnit === 'calendar' || leavesOf(id).some((leaf) => dates.get(leaf).shape.clock.calendarUnit);
    return calendarDays ? cal.calendarDays : cal;
  };
  const bufferUnit = (dep, id) => (bufferClock(dep, id).calendarUnit ? { unit: 'calendar' } : {});

  // Days a task sits past what a link needs. Negative means earlier than it
  // allows. A link on a summary applies to each subtask, so the tightest one counts,
  // except that a firm SF is about the finish of the whole summary: its last subtask.
  const linkBuffer = (dep, id) => {
    const cal = calendars.get(byId.get(id).project.id);
    const clock = bufferClock(dep, id);
    const buffers = leavesOf(id).map((leaf) => {
      const d = dates.get(leaf);
      return clock.diff(requiredStart(dep, dates.get(dep.taskId), d.shape, cal, isFirm(dep)), d.start);
    });
    return isFirm(dep) && dep.type === 'SF' ? Math.max(...buffers) : Math.min(...buffers);
  };
  const linksOf = (task) => (task.deps || [])
    .filter((dep) => byId.has(dep.taskId))
    .map((dep) => ({ taskId: dep.taskId, buffer: linkBuffer(dep, task.id), firm: isFirm(dep), ...bufferUnit(dep, task.id) }));

  // Later than a firm lead allows is a conflict, whatever put the task there.
  for (const { id, dep } of firmLinks) {
    if (byId.get(id).task.status === 'complete' || linkBuffer(dep, id) <= 0) continue;
    const d = dates.get(id);
    d.conflicts = [...(d.conflicts ?? []), dep.taskId];
  }

  // Assemble per-task results.
  const computed = new Map();
  for (const id of order) {
    const { task, project } = byId.get(id);
    const cal = calendars.get(project.id);
    const d = dates.get(id);
    if (isSummary(id)) {
      const leaves = leavesOf(id).map((l) => computed.get(l));
      const weight = (t) => Math.max(1, t.duration);
      const total = leaves.reduce((sum, t) => sum + weight(t), 0);
      const done = leaves.reduce((sum, t) => sum + weight(t) * t.progress, 0);
      const statuses = leaves.map((t) => t.status);
      let status = 'not_started';
      if (statuses.every((s) => s === 'complete')) status = 'complete';
      else if (statuses.includes('blocked')) status = 'blocked';
      else if (statuses.some((s) => s === 'in_progress' || s === 'complete')) status = 'in_progress';
      const openFloats = leaves.filter((t) => t.status !== 'complete').map((t) => t.float);
      computed.set(id, {
        id,
        projectId: project.id,
        start: toIso(d.start),
        end: toIso(d.end),
        duration: Math.max(1, cal.count(d.start, d.end)),
        isSummary: true,
        status,
        progress: Math.round(done / total),
        float: openFloats.length ? Math.min(...openFloats) : 0,
        critical: leaves.some((t) => t.critical),
        driverId: null,
        delay: 0,
        links: linksOf(task),
        conflicts: d.conflicts ?? [],
        health: healthOf({ status, start: d.start, end: d.end, conflicts: d.conflicts ?? [] }, today),
      });
      continue;
    }
    const lateFinish = late.get(id);
    const { clock } = d.shape;
    const floatTo = (finish) => (finish >= d.end ? clock.count(d.end, finish) - 1 : -(clock.count(finish, d.end) - 1));
    const float = floatTo(lateFinish);
    const status = task.status;
    const phase = phaseLate.has(id) && status !== 'complete' && floatTo(phaseLate.get(id)) <= 0 ? phaseOf(id) : null;
    computed.set(id, {
      id,
      projectId: project.id,
      start: toIso(d.start),
      end: toIso(d.end),
      duration: isPointMilestone(task) ? 0 : d.shape.span + 1,
      isSummary: false,
      status,
      progress: task.progress,
      float,
      critical: float <= 0 && status !== 'complete',
      // The phase whose own finish this task drives, if any (FEAT-006); drawing only.
      drivesPhase: phase,
      driverId: d.driverId,
      // How far links pushed a date someone set. A task following its links has no such date.
      delay: d.followsLinks ? 0 : Math.max(0, clock.diff(d.requested, d.start)),
      followsLinks: d.followsLinks,
      linkStart: d.linkStart === null ? null : toIso(d.linkStart),
      links: linksOf(task),
      conflicts: d.conflicts,
      health: healthOf({ status, start: d.start, end: d.end, conflicts: d.conflicts }, today),
    });
  }

  // Outline numbers, in each project's own order.
  for (const project of projects) {
    const walk = (parentId, prefix) => {
      project.tasks
        .filter((t) => (t.parentId || null) === parentId)
        .forEach((t, i) => {
          const wbs = prefix ? `${prefix}.${i + 1}` : String(i + 1);
          computed.get(t.id).wbs = wbs;
          computed.get(t.id).depth = prefix ? prefix.split('.').length : 0;
          walk(t.id, wbs);
        });
    };
    walk(null, '');
  }

  // Project rollups.
  const rollups = new Map();
  for (const project of projects) {
    const leaves = project.tasks.filter((t) => !isSummary(t.id)).map((t) => computed.get(t.id));
    const summary = {
      taskCount: leaves.length,
      openCount: leaves.filter((t) => t.status !== 'complete').length,
      lateCount: leaves.filter((t) => t.health === 'late').length,
      atRiskCount: leaves.filter((t) => t.health === 'at_risk').length,
      start: null,
      end: null,
      progress: 0,
      upstream: 0,
      downstream: 0,
    };
    if (leaves.length) {
      summary.start = leaves.map((t) => t.start).sort()[0];
      summary.end = leaves.map((t) => t.end).sort().at(-1);
      const total = leaves.reduce((sum, t) => sum + Math.max(1, t.duration), 0);
      summary.progress = Math.round(leaves.reduce((sum, t) => sum + Math.max(1, t.duration) * t.progress, 0) / total);
    }
    rollups.set(project.id, summary);
  }

  // Cross-project links, with how much room each one has.
  const crossLinks = [];
  for (const [id, { task, project }] of byId) {
    for (const dep of task.deps || []) {
      const pred = byId.get(dep.taskId);
      if (!pred || pred.project.id === project.id) continue;
      const buffer = linkBuffer(dep, id);
      rollups.get(project.id).upstream++;
      rollups.get(pred.project.id).downstream++;
      crossLinks.push({
        fromProjectId: pred.project.id,
        fromTaskId: dep.taskId,
        toProjectId: project.id,
        toTaskId: id,
        type: dep.type,
        lag: dep.lag | 0,
        ...(dep.lagUnit === 'calendar' ? { lagUnit: 'calendar' } : {}),
        ...bufferUnit(dep, id),
        buffer,
        firm: isFirm(dep),
        state: buffer < 0 || (isFirm(dep) && buffer > 0) ? 'conflict' : buffer === 0 ? 'driving' : 'buffer',
      });
    }
  }

  return { tasks: computed, projects: rollups, crossLinks, cycle: null, drives };
}

function healthOf({ status, start, end, conflicts }, today) {
  if (status === 'complete') return 'complete';
  if (end < today) return 'late';
  if (status === 'blocked' || conflicts.length || (status === 'not_started' && start < today)) return 'at_risk';
  return 'on_track';
}
