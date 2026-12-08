// Timeline layout: a presentation-style view. A date band runs across the middle,
// milestones stand above it, and phases and key tasks hang below in tidy lanes.

import { firstOfMonthN, fmtDate, fmtSpan, monthName, toN, ymd } from '../util.js';
import { conflictBadge, inkOn } from './core.js';
import { conflictLines, hiddenIn, inConflict, visibleSpan, whereIn } from './gantt.js';

const BAND_H = 30;
const BAR_H = 26;
const LANE_GAP = 6;
const STEM_LEVEL = 40;

/**
 * groups: [{ label, color, phases: [{ id, label }], items: [{ key, task, label, start, end, milestone, color, tip, phase, lead, where }] }]
 * Below the band each group's bars go by phase (see phaseSections). With `showWhere`, a
 * milestone that has a `where` (its project and phase, on All projects) says so on a small
 * line in its color between its name and date (FEAT-009).
 */
export function layoutTimeline({ groups, pal, text, width, today, title, subtitle, legend, selectedTask = null, showConflicts = true, note = null, window: picked = null, showWhere = false }) {
  const margin = 20;
  const items = groups.flatMap((g) => g.items);
  const todayN = toN(today);
  // A phase with hidden tasks counts only its visible ones (`fit`), and is cut at the edge.
  const counted = items.filter((i) => i.fit !== null).map((i) => i.fit ?? i);
  let minN = Math.min(...counted.map((i) => toN(i.start)));
  let maxN = Math.max(...counted.map((i) => toN(i.end)));
  if (!counted.length) {
    minN = todayN;
    maxN = todayN + 60;
  }
  // Snap to whole months so the band starts and ends cleanly, except where a picked From
  // or To sets that end exactly.
  if (picked?.start) minN = toN(picked.start);
  if (picked?.end) maxN = toN(picked.end);
  if (maxN < minN) [minN, maxN] = picked?.start ? [minN, minN + 30] : [maxN - 30, maxN];
  const s = ymd(minN);
  const e = ymd(maxN);
  const startN = picked?.start ? minN : firstOfMonthN(s.y, s.m);
  const endN = picked?.end ? maxN : firstOfMonthN(e.y, e.m + 1) - 1;
  const inView = (i) => toN(i.end) >= startN && toN(i.start) <= endN;
  const days = endN - startN + 1;
  const usable = width - margin * 2;
  const X = (n) => margin + ((n - startN) / days) * usable;
  const multi = groups.length > 1;

  const prims = { top: [], above: [], band: [], below: [], foot: [] };
  const titleH = title ? (subtitle ? 62 : 44) : 8;
  if (title) {
    prims.top.push({ t: 'text', x: margin, y: 18, s: title, size: 20, weight: 700, fill: pal.ink, name: 'Chart title' });
    if (subtitle) prims.top.push({ t: 'text', x: margin, y: 42, s: subtitle, size: 13, fill: pal.ink3, name: 'Chart subtitle' });
  }

  // ---- place milestone labels above the band, staggering to avoid overlap ----
  const milestones = items
    .filter((i) => i.milestone && inView(i))
    .sort((a, b) => toN(a.end) - toN(b.end));
  const levels = [];
  // The extra line makes every label taller, so the levels stand further apart.
  const whereH = showWhere && milestones.some((m) => m.where) ? 16 : 0;
  const step = STEM_LEVEL + whereH;
  const placed = milestones.map((m) => {
    // One lasting several days (FEAT-010) spans from sx to ex, its label centred over a
    // bracket; a one-day milestone has sx = ex = cx.
    const ranged = m.start && m.start !== m.end;
    const ex = X(Math.min(toN(m.end), endN) + 0.5);
    const sx = ranged ? X(Math.max(toN(m.start), startN) + 0.5) : ex;
    const cx = (sx + ex) / 2;
    const dateLabel = ranged ? fmtSpan(m.start, m.end) : fmtDate(m.end);
    const name = text.truncate(m.label, Math.max(170, ex - sx), 12.5, 600);
    const where = whereH && m.where ? text.truncate(m.where, 200, 10.5) : '';
    // Staggering counts the whole range, so a neighbour's label can't sit over it.
    const w = Math.max(text.width(name, 12.5, 600), text.width(dateLabel, 11), where ? text.width(where, 10.5) : 0, ex - sx) + 10;
    let left = cx - w / 2;
    left = Math.max(margin, Math.min(left, width - margin - w));
    let level = levels.findIndex((end) => left >= end + 8);
    if (level === -1) {
      level = levels.length;
      levels.push(0);
    }
    levels[level] = left + w;
    return { m, cx, sx, ex, ranged, name, where, dateLabel, left, w, level };
  });
  const aboveH = placed.length ? 18 + levels.length * step : 8;
  const bandY = titleH + aboveH;
  const bandCy = bandY + BAND_H / 2;

  for (const p of placed) {
    const labelCy = bandY - 18 - p.level * step - 16 - whereH;
    const anchorX = Math.max(p.left + p.w / 2, Math.min(p.cx, p.left + p.w / 2));
    const stemTop = labelCy + 16 + whereH;
    if (p.ranged) {
      // A bracket under the label, from its start to its end, with a stem down to each diamond.
      prims.above.push({ t: 'route', points: [[p.sx, stemTop + 6], [p.sx, stemTop], [p.ex, stemTop], [p.ex, stemTop + 6]], stroke: pal.ink3, width: 1.2, fill: 'none', name: `Range: ${p.m.label}` });
      prims.above.push({ t: 'line', x1: p.sx, y1: stemTop + 6, x2: p.sx, y2: bandY, stroke: pal.gridStrong, width: 1 });
      prims.above.push({ t: 'line', x1: p.ex, y1: stemTop + 6, x2: p.ex, y2: bandY, stroke: pal.gridStrong, width: 1 });
    } else {
      prims.above.push({ t: 'line', x1: p.cx, y1: stemTop, x2: p.cx, y2: bandY, stroke: pal.gridStrong, width: 1 });
    }
    prims.above.push({ t: 'text', x: anchorX, y: labelCy - 7, s: p.name, size: 12.5, weight: 600, fill: selectedTask && p.m.task === selectedTask ? pal.selected : pal.ink, anchor: 'middle', tip: p.m.tip, task: p.m.task, name: p.m.label });
    if (p.where) prims.above.push({ t: 'text', x: anchorX, y: labelCy + 9, s: p.where, size: 10.5, fill: p.m.color, anchor: 'middle', tip: p.m.tip, task: p.m.task, name: `Where: ${p.m.where}` });
    prims.above.push({ t: 'text', x: anchorX, y: labelCy + 8 + whereH, s: p.dateLabel, size: 11, fill: pal.ink2, anchor: 'middle', tip: p.m.tip, task: p.m.task });
  }

  // ---- the date band ----
  prims.band.push({ t: 'rect', x: margin, y: bandY, w: usable, h: BAND_H, r: 6, fill: pal.summary, name: 'Date band' });
  const bandInk = inkOn(pal.summary);
  const monthCells = [];
  // A picked window can start or end mid-month: those months are cut to it.
  for (let c = { y: s.y, m: s.m }; firstOfMonthN(c.y, c.m) <= endN; c = c.m === 11 ? { y: c.y + 1, m: 0 } : { y: c.y, m: c.m + 1 }) {
    monthCells.push({ ...c, from: Math.max(startN, firstOfMonthN(c.y, c.m)), to: Math.min(endN + 1, firstOfMonthN(c.y, c.m + 1)) });
  }
  const monthW = usable / Math.max(1, monthCells.length);
  const showAll = monthW >= 44;
  monthCells.forEach((cell) => {
    const x = X(cell.from);
    const w = X(cell.to) - x;
    if (cell.from !== startN) {
      prims.band.push({ t: 'line', x1: x, y1: bandY + 6, x2: x, y2: bandY + BAND_H - 6, stroke: bandInk, width: 0.6 });
    }
    const isQuarterStart = cell.m % 3 === 0;
    if (showAll || (monthW >= 15 && isQuarterStart) || (cell.m === 0)) {
      const withYear = cell.m === 0 || cell.from === startN;
      const label = withYear && monthW >= 44 ? `${monthName(cell.m)} '${String(cell.y).slice(2)}` : showAll ? monthName(cell.m) : `${monthName(cell.m)} '${String(cell.y).slice(2)}`;
      const room = showAll ? w : w * 3;
      if (text.width(label, 11.5, 600) < room - 4) {
        prims.band.push({ t: 'text', x: showAll ? x + w / 2 : x + 4, y: bandCy, s: label, size: 11.5, weight: 600, fill: bandInk, anchor: showAll ? 'middle' : 'start' });
      }
    }
  });
  for (const p of placed) {
    if (p.ranged) {
      prims.band.push({ t: 'rect', x: p.sx, y: bandY - 1.5, w: p.ex - p.sx, h: 3, fill: p.m.color, tip: p.m.tip, task: p.m.task, name: `Milestone span: ${p.m.label}` });
      prims.band.push({ t: 'diamond', cx: p.sx, cy: bandY, r: 7.5, fill: p.m.color, stroke: pal.surface, strokeWidth: 1.5, tip: p.m.tip, task: p.m.task, name: `Milestone start: ${p.m.label}` });
      if (selectedTask && p.m.task === selectedTask) prims.band.push({ t: 'diamond', cx: p.sx, cy: bandY, r: 12, fill: 'none', stroke: pal.selected, strokeWidth: 2, tip: p.m.tip, task: p.m.task, selected: 'ring' });
    }
    prims.band.push({ t: 'diamond', cx: p.ex, cy: bandY, r: 7.5, fill: p.m.color, stroke: pal.surface, strokeWidth: 1.5, tip: p.m.tip, task: p.m.task, name: `Milestone: ${p.m.label}` });
    if (selectedTask && p.m.task === selectedTask) prims.band.push({ t: 'diamond', cx: p.ex, cy: bandY, r: 12, fill: 'none', stroke: pal.selected, strokeWidth: 2, tip: p.m.tip, task: p.m.task, selected: 'ring' });
    if (showConflicts && p.m.conflict) prims.band.push(...conflictBadge(p.sx - 7, bandY - 7, pal, { tip: p.m.tip, task: p.m.task }, 6));
  }

  // ---- bars below the band: a section per phase, each packed into its own lanes ----
  let y = bandY + BAND_H + 14;
  const badges = []; // over the bars and their labels
  const barsTop = y;
  // Draws a bar in the first of `lanes` (row ends, from `top` down) with room for it.
  // BUG-016: each lane keeps where its last bar ends (`end`) and how far that bar's label
  // reaches (`reach`). A bar may start right where the bar before it ends, but a label drawn
  // beside a bar, on either side, still keeps 8 px clear.
  const drawBar = (bar, lanes, top) => {
    // A bar reaching past the band's ends is cut there; its label keeps the real dates.
    const cutLeft = toN(bar.start) < startN;
    const cutRight = toN(bar.end) > endN;
    const x = X(Math.max(toN(bar.start), startN));
    const w = Math.max(6, X(Math.min(toN(bar.end), endN) + 1) - x);
    // Drawn 2 px short at its right end, so bars that touch on a line don't read as one.
    const dw = w - 2 >= 6 ? w - 2 : w;
    const dates = bar.start === bar.end ? fmtDate(bar.start) : `${fmtDate(bar.start)} – ${fmtDate(bar.end)}`;
    const full = `${cutLeft ? '‹ ' : ''}${bar.label} · ${dates}${cutRight ? ' ›' : ''}`;
    // A conflict mark sits inside the bar's left end, or just left of a bar too short for it.
    const mark = showConflicts && bar.conflict;
    const markInside = mark && w >= 24;
    const pad = markInside ? 16 : 0;
    const markOutside = mark && !markInside ? 18 : 0;
    const inside = text.width(full, 12, 500) + 16 + pad <= w ? full : text.width(bar.label, 12, 500) + 16 + pad <= w ? bar.label : null;
    let outside = null;
    let reach = x + w;
    if (!inside) {
      const room = width - margin - (x + w) - 6;
      const wanted = text.truncate(full, Math.max(0, Math.min(room, 300)), 12);
      if (wanted && wanted !== '…') {
        outside = wanted;
        reach = x + w + 6 + text.width(outside, 12);
      } else {
        // No room on the right; put the label on the left of the bar.
        const roomLeft = x - margin - 6 - markOutside;
        const left = text.truncate(full, Math.max(0, Math.min(roomLeft, 300)), 12);
        if (left && left !== '…') bar.leftLabel = left;
      }
    }
    const leftEdge = (bar.leftLabel ? x - 6 - text.width(bar.leftLabel, 12) : x) - markOutside;
    const ownGap = leftEdge < x ? 8 : 0;
    let lane = lanes.findIndex((l) => leftEdge >= (l.reach > l.end ? l.reach + 8 : l.end + ownGap));
    if (lane === -1) {
      lane = lanes.length;
      lanes.push(null);
    }
    lanes[lane] = { end: x + Math.max(w, dw + 2), reach };
    const barY = top + lane * (BAR_H + LANE_GAP);
    prims.below.push({ t: 'rect', x, y: barY, w: dw, h: BAR_H, r: 5, fill: bar.color, tip: bar.tip, task: bar.task, name: bar.label });
    if (selectedTask && bar.task === selectedTask) prims.below.push({ t: 'rect', x: x - 3, y: barY - 3, w: dw + 6, h: BAR_H + 6, r: 7, stroke: pal.selected, strokeWidth: 2, tip: bar.tip, task: bar.task, selected: 'ring' });
    if (mark) badges.push(...conflictBadge(markInside ? x + 12 : x - 10, barY + BAR_H / 2, pal, { tip: bar.tip, task: bar.task }, 7));
    if (bar.progress > 0 && bar.progress < 100) {
      prims.below.push({ t: 'rect', x: x + 4, y: barY + BAR_H - 6, w: Math.max(2, (dw - 8) * bar.progress / 100), h: 3, r: 1.5, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, name: `Progress: ${bar.label}` });
    }
    if (inside) {
      prims.below.push({ t: 'text', x: x + 8 + pad, y: barY + BAR_H / 2 - 2, s: inside, size: 12, weight: 500, fill: inkOn(bar.color), tip: bar.tip, task: bar.task, w: dw - 10 - pad });
    } else if (outside) {
      prims.below.push({ t: 'text', x: x + w + 6, y: barY + BAR_H / 2, s: outside, size: 12, fill: pal.ink, tip: bar.tip, task: bar.task });
    } else if (bar.leftLabel) {
      prims.below.push({ t: 'text', x: x - 6 - markOutside, y: barY + BAR_H / 2, s: bar.leftLabel, size: 12, fill: pal.ink, anchor: 'end', tip: bar.tip, task: bar.task });
    }
  };
  groups.forEach((group) => {
    // A section with nothing in view, every task hidden or outside the From / To window,
    // is left out together with its line. A phase bar outside the window leaves its name.
    const sections = phaseSections(group)
      .map((section) => ({ ...section, lead: section.lead && inView(section.lead) ? section.lead : null, bars: section.bars.filter(inView) }))
      .filter((section) => section.lead || section.bars.length);
    if (multi) {
      prims.below.push({ t: 'rect', x: margin, y: y + 3, w: 10, h: 10, r: 3, fill: group.color });
      prims.below.push({ t: 'text', x: margin + 15, y: y + 8, s: group.label, size: 12.5, weight: 600, fill: pal.ink, name: group.label });
      y += 20;
    }
    if (!sections.length && multi) {
      prims.below.push({ t: 'text', x: margin + 15, y: y + 6, s: group.items.some((i) => i.milestone && inView(i)) ? 'Milestones shown above' : 'Nothing to show', size: 11.5, fill: pal.ink3 });
      y += 18;
    }
    sections.forEach((section, index) => {
      // A faint line between phases, so a task can't be read as part of the phase above it.
      if (index) {
        prims.below.push({ t: 'line', x1: margin, y1: y + 2, x2: width - margin, y2: y + 2, stroke: pal.gridStrong, width: 1, name: 'Phase divider' });
        y += 10;
      }
      // All tasks has no phase bars, so a small name starts the section instead. Tasks under no
      // phase are only called "Other" when there are phases to tell them from.
      if (!section.lead && !(section.other && sections.length === 1)) {
        prims.below.push({ t: 'text', x: margin, y: y + 6, s: text.truncate(section.label, usable, 11, 600), size: 11, weight: 600, fill: pal.ink3, name: `Phase: ${section.label}` });
        y += 18;
      }
      // The phase's own bar has a row to itself, with its tasks packed by date below it.
      if (section.lead) {
        drawBar(section.lead, [], y);
        y += BAR_H + LANE_GAP;
      }
      const lanes = [];
      for (const bar of section.bars) drawBar(bar, lanes, y);
      y += lanes.length * (BAR_H + LANE_GAP);
    });
    if (multi) y += 8;
  });
  prims.below.push(...badges);
  const bottom = Math.max(y, barsTop) + 6;

  // ---- today ----
  if (todayN >= startN && todayN <= endN) {
    const x = X(todayN + 0.5);
    prims.foot.push({ t: 'line', x1: x, y1: bandY - 6, x2: x, y2: bottom, stroke: pal.today, width: 1.2, dash: '3 3' });
    prims.foot.push({ t: 'rect', x: x - 20, y: bottom - 2, w: 40, h: 15, r: 3, fill: pal.today, name: 'Today marker' });
    prims.foot.push({ t: 'text', x, y: bottom + 5.5, s: 'Today', size: 10, weight: 600, fill: pal.surface, anchor: 'middle' });
  }

  let height = bottom + 20;

  if (legend && multi) {
    let x = margin;
    const ly = height + 6;
    for (const group of groups) {
      prims.foot.push({ t: 'rect', x, y: ly - 5, w: 10, h: 10, r: 3, fill: group.color });
      const label = group.label;
      prims.foot.push({ t: 'text', x: x + 14, y: ly, s: label, size: 11, fill: pal.ink2 });
      x += 14 + text.width(label, 11) + 18;
    }
    height += 20;
  }
  // Says what this chart leaves out, such as hidden tasks, so a slide doesn't pass for the whole plan.
  if (legend && note) {
    prims.foot.push({ t: 'text', x: margin, y: height + 6, s: note, size: 11, fill: pal.ink2, name: 'Note' });
    height += 20;
  }

  return {
    width,
    height,
    primitives: [...prims.top, ...prims.above, ...prims.below, ...prims.foot, ...prims.band],
    count: items.length,
  };
}

// ---- phases -----------------------------------------------------------------

const byDate = (a, b) => toN(a.start) - toN(b.start) || toN(a.end) - toN(b.end);

// A group's bars split by phase: each phase in task-list order, led by its own bar when
// it's shown, then the tasks under no phase together as "Other", each packed by date.
export function phaseSections(group) {
  const bars = group.items.filter((i) => !i.milestone);
  const phases = group.phases ?? [];
  const known = new Set(phases.map((p) => p.id));
  return [
    ...phases.map((p) => ({
      label: p.label,
      lead: bars.find((b) => b.lead && b.phase === p.id) ?? null,
      bars: bars.filter((b) => !b.lead && b.phase === p.id).sort(byDate),
    })),
    { label: 'Other', other: true, lead: null, bars: bars.filter((b) => !known.has(b.phase)).sort(byDate) },
  ];
}

// The top-level summaries (phases) in task-list order, and the phase each task sits under:
// a task's top-level ancestor if that's a summary, else null.
function phasesOf(project) {
  const byId = new Map(project.tasks.map((t) => [t.id, t]));
  const phases = project.tasks.filter((t) => !t.parentId && t.computed.isSummary);
  const ids = new Set(phases.map((t) => t.id));
  const phaseOf = (task) => {
    let top = task;
    while (top.parentId && byId.has(top.parentId)) top = byId.get(top.parentId);
    return ids.has(top.id) ? top.id : null;
  };
  return { phases: phases.map((t) => ({ id: t.id, label: t.name })), phaseOf };
}

// ---- item selection ---------------------------------------------------------

function itemFrom(task, color, state, projectName) {
  const c = task.computed;
  const range = c.start === c.end ? fmtDate(c.start, true) : `${fmtDate(c.start)} – ${fmtDate(c.end, true)}`;
  return {
    key: task.id,
    task: task.id,
    label: task.name,
    start: c.start,
    end: c.end,
    milestone: !!task.milestone,
    color,
    progress: c.progress,
    conflict: inConflict(task, state),
    tip: [task.name, projectName, range, `${c.progress}% complete${task.pocName ? ` · POC: ${task.pocName}` : ''}`, ...conflictLines(task, state)].filter(Boolean).join('\n'),
  };
}

// "key" shows milestones, top-level phases and tasks flagged for the timeline.
export function selectTasks(project, scope) {
  if (scope === 'all') return project.tasks.filter((t) => !t.computed.isSummary);
  const flagged = project.tasks.filter(
    (t) => t.milestone || t.onTimeline || (t.computed.isSummary && t.computed.depth === 0),
  );
  return flagged.length ? flagged : project.tasks;
}

// Hidden tasks, and everything under them, are left out of a project's timeline.
export function projectGroups(project, scope, colorFn, state, hidden = new Set()) {
  const color = colorFn(project.color);
  const hiddenAll = hiddenIn(project, hidden);
  const visible = { ...project, tasks: project.tasks.filter((t) => !hiddenAll.has(t.id)) };
  const { phases, phaseOf } = phasesOf(visible);
  const items = selectTasks(visible, scope).map((t) => {
    const item = { ...itemFrom(t, color, state), ...phaseFields(t, phaseOf) };
    const fit = visibleSpan(t, project, hiddenAll);
    return fit === undefined ? item : { ...item, fit };
  });
  return [{ label: project.name, color, items, phases }];
}

// Which phase an item sits under, and whether it's that phase's own bar.
const phaseFields = (task, phaseOf) => ({ phase: phaseOf(task), lead: !task.parentId && task.computed.isSummary });

// `projects` is the ones on show; `state` stays whole, for looking up any task. Hidden
// tasks, and everything under them, are left out too (FEAT-015).
export function portfolioGroups(state, scope, colorFn, projects = state.projects, hidden = new Set()) {
  return projects
    .filter((p) => p.tasks.length)
    .map((project) => {
      const color = colorFn(project.color);
      const hiddenAll = hiddenIn(project, hidden);
      const visible = { ...project, tasks: project.tasks.filter((t) => !hiddenAll.has(t.id)) };
      const { phases, phaseOf } = phasesOf(visible);
      const items = selectTasks(visible, scope).map((t) => {
        const item = {
          ...itemFrom(t, color, state, project.name),
          ...phaseFields(t, phaseOf),
          ...(t.milestone ? { where: whereIn(project, t) } : {}),
        };
        const fit = visibleSpan(t, project, hiddenAll);
        return fit === undefined ? item : { ...item, fit };
      });
      return { label: project.name, color, items, phases };
    });
}
