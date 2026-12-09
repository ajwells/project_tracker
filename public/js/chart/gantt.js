// Gantt layout: turns rows and links into drawing primitives split by region, so
// the screen can pin the header and labels while exports draw them all at once.

import { fmtDate, fmtRange, fmtSpan, fromN, plural, shortDuration, toN, ymd } from '../util.js';
import { conflictBadge, mix } from './core.js';
import { axisBands, unitForScale, ZOOMS } from './scale.js';

const ROW = 30;
const HEAD = 46;
const INDENT = 14;

/**
 * rows: { key, task, label, wbs, depth, kind: task|summary|milestone|project|external,
 *         start, end, progress, color, poc, critical, phase, baseline, external, tip, drag, collapsible }
 * links: { from, to, type, lag, lagUnit, cross, critical, phase }   // phase: { id, name, slot }   // from/to are row keys
 * holidays: ISO dates to shade as days off. showLags labels links that have a lead or lag.
 * pointPaths (on screen, All projects): draws each row's and link's `pointPhase` as an outline
 * tagged with its project (`pathsOf`), hidden until that project's name row is pointed at.
 * A project row's `paths` ({ kept }) gets the "paths" mark that keeps them on (D-086).
 * What drives a target (TASK-011): rows on its path come `critical`, drawn red, and
 * `drivesLabel` names that red in the legend ("Drives Go-live"). A row's `spare`
 * ({ days, unit }) puts "5d spare" beside its bar; a `faded` row can't move the target.
 */
export function layoutGantt({
  rows, links, pal, text, width, zoom = 'fit', labelWidth = 300, showPoc = true, showWbs = true,
  showCritical = true, showPhases = true, showBaseline = false, showConflicts = true, today, title, subtitle, legend = false, range, selectedTask = null,
  holidays = [], showLags = true, note = null, window: picked = null, showWhere = false, pointPaths = false, drivesLabel = null,
}) {
  // A summary with hidden subtasks counts only its visible ones (`fit`), so hiding a
  // task can shrink the chart; its own bar is then cut at the edge.
  const dated = rows.filter((r) => r.start && r.fit !== null);
  const spanOf = (r) => r.fit ?? r;
  const baselineOf = (r) => (r.fit ? null : r.baseline);
  let minN = Math.min(...dated.flatMap((r) => [toN(spanOf(r).start), baselineOf(r) ? toN(r.baseline.start) : Infinity]));
  let maxN = Math.max(...dated.flatMap((r) => [toN(spanOf(r).end), baselineOf(r) ? toN(r.baseline.end) : -Infinity]));
  if (!dated.length) {
    minN = toN(today);
    maxN = minN + 30;
  }
  if (range) {
    minN = Math.min(minN, toN(range.start));
    maxN = Math.max(maxN, toN(range.end));
  }
  // A picked From or To sets that end of the chart exactly, with no padding. The other
  // end stays automatic.
  const fromSet = !!picked?.start;
  const toSet = !!picked?.end;
  if (fromSet) minN = toN(picked.start);
  if (toSet) maxN = toN(picked.end);
  if (maxN < minN) [minN, maxN] = fromSet ? [minN, minN + 30] : [maxN - 30, maxN];
  const todayN = toN(today);
  const span = maxN - minN + 1;
  const pad = Math.max(2, Math.round(span * 0.03));
  const startN = fromSet ? minN : minN - pad;
  const roughPpd = zoom === 'fit' ? Math.max(0.3, (width - labelWidth) / (span + (fromSet ? 0 : pad) + (toSet ? 0 : pad))) : ZOOMS[zoom].ppd;
  const endN = toSet ? maxN : maxN + pad + Math.ceil(64 / roughPpd);
  const days = endN - startN + 1;

  const fitPpd = Math.max(0.3, (width - labelWidth) / days);
  const ppd = zoom === 'fit' ? Math.min(fitPpd, 40) : ZOOMS[zoom].ppd;
  const chartW = zoom === 'fit' ? Math.max(width - labelWidth, days * ppd) : Math.max(days * ppd, width - labelWidth);
  const totalW = labelWidth + chartW;
  const X = (n) => labelWidth + (n - startN) * ppd;
  const unit = unitForScale(ppd);

  const titleH = title ? (subtitle ? 58 : 40) : 0;
  const top = titleH;
  const rowsTop = top + HEAD;
  const bodyRows = rows.length;
  const rowsBottom = rowsTop + bodyRows * ROW;
  const legendH = legend ? 32 : 0;
  const totalH = rowsBottom + legendH;

  const regions = { top: [], corner: [], head: [], labels: [], body: [], foot: [] };
  const rowIndex = new Map(rows.map((r, i) => [r.key, i]));
  const rowY = (i) => rowsTop + i * ROW;

  // ---- title ----
  if (title) {
    regions.top.push({ t: 'text', x: 0, y: 16, s: title, size: 20, weight: 700, fill: pal.ink, name: 'Chart title' });
    if (subtitle) regions.top.push({ t: 'text', x: 0, y: 40, s: subtitle, size: 13, fill: pal.ink3, name: 'Chart subtitle' });
  }

  // ---- header ----
  regions.corner.push({ t: 'rect', x: 0, y: top, w: labelWidth, h: HEAD, fill: pal.surface2, name: 'Header background' });
  regions.corner.push({ t: 'text', x: 10, y: top + HEAD - 14, s: 'Task', size: 12, weight: 600, fill: pal.ink2 });
  if (showPoc) regions.corner.push({ t: 'text', x: labelWidth - 10, y: top + HEAD - 14, s: 'POC', size: 12, weight: 600, fill: pal.ink2, anchor: 'end' });
  regions.head.push({ t: 'rect', x: labelWidth, y: top, w: chartW, h: HEAD, fill: pal.surface2, name: 'Timescale background' });

  const { top: topBand, bottom: bottomBand } = axisBands(startN, endN, unit);
  for (const cell of topBand) {
    const x = X(cell.from);
    const w = (cell.to - cell.from) * ppd;
    if (cell.from !== startN) regions.head.push({ t: 'line', x1: x, y1: top, x2: x, y2: top + HEAD, stroke: pal.gridStrong });
    const label = text.truncate(cell.label, w - 8, 12, 600);
    if (label) regions.head.push({ t: 'text', x: x + 6, y: top + 13, s: label, size: 12, weight: 600, fill: pal.ink });
  }
  for (const cell of bottomBand) {
    const x = X(cell.from);
    const w = (cell.to - cell.from) * ppd;
    regions.body.push({ t: 'line', x1: x, y1: rowsTop, x2: x, y2: rowsBottom, stroke: pal.grid, skipPptx: unit === 'day' });
    if (w >= text.width(cell.label, 11) + 2) {
      regions.head.push({ t: 'text', x: x + w / 2, y: top + 33, s: cell.label, size: 11, fill: pal.ink2, anchor: 'middle' });
    }
  }
  regions.head.push({ t: 'line', x1: labelWidth, y1: top + HEAD, x2: totalW, y2: top + HEAD, stroke: pal.gridStrong });
  regions.corner.push({ t: 'line', x1: 0, y1: top + HEAD, x2: labelWidth, y2: top + HEAD, stroke: pal.gridStrong });

  // ---- holidays ----
  // Above the weekend shading, which is drawn under it, and under everything else.
  // Days in a row are one band, so a holiday week reads as one.
  const holidayRuns = runsOf(holidays.map(toN).filter((n) => n >= startN && n <= endN));
  for (const run of holidayRuns.reverse()) {
    const x = X(run.from);
    const w = (run.to - run.from + 1) * ppd;
    const tip = `${run.from === run.to ? 'Holiday' : 'Holidays'}: ${fmtRange(fromN(run.from), fromN(run.to))}`;
    regions.body.unshift({ t: 'rect', x, y: rowsTop, w, h: rowsBottom - rowsTop, fill: pal.holiday, tip, name: tip });
    regions.head.push({ t: 'rect', x, y: top + HEAD - 4, w: Math.max(2, w), h: 4, fill: pal.holidayMark, tip, name: `${tip} (header)` });
  }

  // ---- weekend shading ----
  if (unit === 'day' || unit === 'week') {
    for (let n = startN; n <= endN; n++) {
      const { dow } = ymd(n);
      if (dow === 6 && n + 1 <= endN) {
        regions.body.unshift({ t: 'rect', x: X(n), y: rowsTop, w: 2 * ppd, h: rowsBottom - rowsTop, fill: pal.weekend, skipPptx: true });
      } else if (dow === 0 && n === startN) {
        regions.body.unshift({ t: 'rect', x: X(n), y: rowsTop, w: ppd, h: rowsBottom - rowsTop, fill: pal.weekend, skipPptx: true });
      }
    }
  }

  // ---- labels and row lines ----
  regions.labels.unshift({ t: 'rect', x: 0, y: rowsTop, w: labelWidth, h: rowsBottom - rowsTop, fill: pal.surface, name: 'Label background' });
  for (let i = 0; i <= bodyRows; i++) {
    const y = rowY(i);
    regions.body.push({ t: 'line', x1: labelWidth, y1: y, x2: totalW, y2: y, stroke: pal.grid, skipPptx: i === 0 });
    regions.labels.push({ t: 'line', x1: 0, y1: y, x2: labelWidth, y2: y, stroke: pal.grid, skipPptx: i === 0 });
  }
  regions.labels.push({ t: 'line', x1: labelWidth - 0.5, y1: rowsTop, x2: labelWidth - 0.5, y2: rowsBottom, stroke: pal.gridStrong });
  regions.corner.push({ t: 'line', x1: labelWidth - 0.5, y1: top, x2: labelWidth - 0.5, y2: top + HEAD, stroke: pal.gridStrong });

  // Tinted rows for projects, so the portfolio view reads as groups.
  rows.forEach((row, i) => {
    if (row.kind === 'project') {
      regions.body.unshift({ t: 'rect', x: labelWidth, y: rowY(i), w: chartW, h: ROW, fill: pal.surface2, skipPptx: false, name: 'Group row' });
    }
  });

  const pocW = showPoc ? Math.min(100, labelWidth * 0.3) : 0;
  rows.forEach((row, i) => {
    const y = rowY(i);
    const cy = y + ROW / 2;
    if (selectedTask && row.task === selectedTask) {
      regions.labels.push({ t: 'rect', x: 0, y, w: labelWidth, h: ROW, fill: pal.selectedBand, selected: 'band' });
      regions.body.push({ t: 'rect', x: labelWidth, y, w: totalW - labelWidth, h: ROW, fill: pal.selectedBand, selected: 'band' });
    }
    if (row.kind === 'project') regions.labels.push({ t: 'rect', x: 0, y, w: labelWidth, h: ROW, fill: pal.surface2 });
    const heavy = row.kind === 'summary' || row.kind === 'project';
    let x = 10 + row.depth * INDENT;
    if (row.collapsible) {
      const open = !row.collapsed;
      regions.labels.push({ t: 'text', x, y: cy, s: open ? '▾' : '▸', size: 11, fill: pal.ink3, task: `toggle:${row.key}`, skipPptx: !!row.exporting });
      x += 13;
    }
    if (row.kind === 'project') {
      regions.labels.push({ t: 'rect', x, y: cy - 5, w: 10, h: 10, r: 3, fill: row.color });
      x += 15;
    }
    if (showWbs && row.wbs) {
      regions.labels.push({ t: 'text', x, y: cy, s: row.wbs, size: 11, fill: pal.ink3 });
      x += Math.max(14, text.width(row.wbs, 11)) + 6;
    }
    // Repeated by the name, so it shows while the bar is scrolled out of view.
    if (showConflicts && row.conflict) {
      regions.labels.push({ t: 'text', x, y: cy, s: '!', size: 12.5, weight: 700, fill: pal.conflict, tip: row.tip, task: row.task, conflict: true, name: 'Conflict' });
      x += 10;
    }
    // A project's row on All projects has its own eye, which hides the whole project (FEAT-017).
    const projectEye = row.kind === 'project' && row.projectEye && !row.exporting;
    const eye = (row.hideable || projectEye) && !row.exporting;
    // A linked row dragged somewhere else has a ↺ in the same spot, to put it back (D-091).
    const back = row.moved && !row.exporting;
    const nameRight = labelWidth - (showPoc ? pocW + 12 : 8);
    if (eye) regions.labels.push(...(projectEye ? projectEyeButton(nameRight - 18, cy, row, pal) : eyeButton(nameRight - 18, cy, row, pal)));
    if (back) regions.labels.push(...backButton(nameRight - 18, cy, row, pal));
    // "phases ▾" beside a project's eye: the list to hide or show each phase (D-136).
    const phasesRight = nameRight - (eye || back ? 22 : 0);
    const phases = row.kind === 'project' && row.phaseList?.length && !row.exporting ? phasesMark(phasesRight, cy, row, pal, text, labelWidth < 240) : null;
    if (phases) regions.labels.push(...phases.prims);
    const markRight = phasesRight - (phases ? phases.w + 6 : 0);
    const mark = row.kind === 'project' && row.paths && !row.exporting ? pathsMark(markRight, cy, row, pal, text) : null;
    if (mark) regions.labels.push(...mark.prims);
    const nameMax = markRight - x - (mark ? mark.w + 6 : 0);
    regions.labels.push({
      t: 'text', x, y: cy, s: text.truncate(row.label, nameMax, 12.5, heavy ? 600 : 400), size: 12.5,
      weight: heavy ? 600 : 400, fill: row.faded ? mix(pal.ink, pal.surface, 0.55) : row.external ? pal.ink2 : pal.ink, italic: !!row.external, tip: row.tip,
      task: row.task, w: nameMax, name: row.label,
    });
    if (showPoc && row.poc) {
      regions.labels.push({ t: 'text', x: labelWidth - 10, y: cy, s: text.truncate(row.poc, pocW, 11.5), size: 11.5, fill: pal.ink2, anchor: 'end' });
    }
  });

  // ---- baseline ----
  if (showBaseline) {
    rows.forEach((row, i) => {
      if (!row.baseline) return;
      const x = X(toN(row.baseline.start));
      const w = Math.max(3, (toN(row.baseline.end) - toN(row.baseline.start) + 1) * ppd);
      regions.body.push({ t: 'rect', x, y: rowY(i) + ROW - 7, w, h: 3, r: 1, fill: pal.baseline, tip: `Baseline: ${fmtDate(row.baseline.start)} – ${fmtDate(row.baseline.end)}`, name: `Baseline: ${row.label}` });
    });
  }

  // ---- bars ----
  const geometry = new Map();
  const rings = []; // drawn last, so the arrows don't cross them
  const pointed = []; // phase paths shown only while their project's row is pointed at
  const cutMarks = []; // over the bars they mark
  rows.forEach((row, i) => {
    if (!row.start) return;
    const y = rowY(i);
    // A bar reaching past either end of the chart is cut there, with a mark saying it goes on.
    const fromN0 = toN(row.start);
    const toN1 = toN(row.end) + 1;
    // On a small tab of the chart's own color, so it reads on any bar in either theme.
    const markY = y + ROW / 2;
    const hit = { tip: row.tip, task: row.task };
    const tab = (left, s) => [
      { t: 'rect', x: left, y: markY - 8, w: 14, h: 16, r: 3, fill: pal.surface, stroke: pal.ink3, strokeWidth: 0.8, ...hit, name: `Continues: ${row.label}` },
      { t: 'text', x: left + 7, y: markY - 1, s, size: 15, weight: 700, fill: pal.ink, anchor: 'middle', ...hit, name: `Continues: ${row.label} (mark)` },
    ];
    // Wholly outside the chart's dates: the row stays, empty, with a tab at the edge it's past.
    if (toN1 <= startN) {
      cutMarks.push(...tab(X(startN) + 1, '‹'));
      return;
    }
    if (fromN0 > endN) {
      cutMarks.push(...tab(X(endN + 1) - 15, '›'));
      return;
    }
    const cutLeft = fromN0 < startN;
    const cutRight = toN1 > endN + 1;
    const x = X(Math.max(fromN0, startN));
    const w = Math.max(3, (Math.min(toN1, endN + 1) - Math.max(fromN0, startN)) * ppd);
    if (cutLeft) cutMarks.push(...tab(x + 1, '‹'));
    if (cutRight) cutMarks.push(...tab(x + w - 15, '›'));
    const barY = y + (showBaseline ? 5 : 7);
    const barH = showBaseline ? 14 : 16;
    const isCritical = showCritical && row.critical;
    // A phase's own path, where it isn't already on the project's red one (D-038).
    const pathColor = isCritical ? pal.critical : showPhases && row.phase ? phaseColor(pal, row.phase) : null;
    const base = { tip: row.tip, task: row.task };
    const isSelected = selectedTask && row.task === selectedTask;
    const pointColor = pointPaths && row.pointPhase && !isCritical ? phaseColor(pal, row.pointPhase) : null;
    // A task that can't move the target is drawn faded (D-097), in every export too.
    const faded = (color, amount = 0.6) => (row.faded ? mix(color, pal.surface, amount) : color);
    // "5d spare" just past the bar, or past a milestone's date (D-106).
    const spareText = row.spare ? `${shortDuration(row.spare.days, row.spare.unit)} spare` : '';
    const addSpare = (left, cy, geo) => {
      const s = text.truncate(spareText, totalW - left - 2, 10.5, 600);
      if (!s) return;
      regions.body.push({ t: 'text', x: left, y: cy, s, size: 10.5, weight: 600, fill: pal.spare, tip: row.tip, task: row.task, name: `Spare: ${row.label}` });
      geo.clearRight = left + text.width(s, 10.5, 600);
    };
    if (pointColor && row.kind === 'milestone') {
      pointed.push({ t: 'diamond', cx: X(toN(row.end)) + ppd / 2, cy: barY + barH / 2, r: 7, fill: 'none', stroke: pointColor, strokeWidth: 2, paths: row.pathsOf });
    } else if (pointColor) {
      pointed.push({ t: 'rect', x, y: barY, w, h: barH, r: 4, fill: 'none', stroke: pointColor, strokeWidth: 1.5, paths: row.pathsOf });
    }
    if (showConflicts && row.conflict) {
      // On the top left corner of the bar or diamond, clear of an arrow coming into its
      // middle, and moved in where the label column would cover it.
      const left = row.kind === 'milestone' ? X(Math.max(toN(row.start), startN)) + ppd / 2 - 5 : x + 1;
      rings.push(...conflictBadge(Math.max(left, labelWidth + 8), barY - 1, pal, base, 7));
    }
    if (isSelected && row.kind !== 'milestone') {
      rings.push({ t: 'rect', x: x - 3, y: barY - 3, w: w + 6, h: barH + 6, r: 6, stroke: pal.selected, strokeWidth: 2, ...base, selected: 'ring' });
    }

    if (row.kind === 'milestone') {
      const cx = X(toN(row.end)) + ppd / 2;
      const cy = barY + barH / 2;
      // One lasting several days (FEAT-010): a diamond at each end, joined by a line.
      const ranged = row.start !== row.end;
      const sx = ranged ? X(Math.max(toN(row.start), startN)) + ppd / 2 : cx;
      if (isSelected) {
        rings.push({ t: 'diamond', cx, cy, r: 11, fill: 'none', stroke: pal.selected, strokeWidth: 2, ...base, selected: 'ring' });
        if (ranged) rings.push({ t: 'diamond', cx: sx, cy, r: 11, fill: 'none', stroke: pal.selected, strokeWidth: 2, ...base, selected: 'ring' });
      }
      const geo = { left: sx - 7, right: cx + 7, cy };
      geometry.set(row.key, geo);
      const fill = faded(row.progress >= 100 ? pal.ink2 : row.color);
      const stroke = { stroke: pathColor ?? pal.surface, strokeWidth: pathColor ? 2 : 1 };
      if (ranged) {
        regions.body.push(
          { t: 'rect', x: sx, y: cy - 1.5, w: cx - sx, h: 3, fill, ...base, drag: row.drag, name: `Milestone span: ${row.label}` },
          { t: 'diamond', cx: sx, cy, r: 7, fill, ...stroke, ...base, drag: row.drag, name: `Milestone start: ${row.label}` },
        );
      }
      regions.body.push({
        t: 'diamond', cx, cy, r: 7, fill, ...stroke, ...base, drag: row.drag, name: `Milestone: ${row.label}`,
      });
      const room = totalW - (cx + 19);
      const label = text.truncate(ranged ? fmtSpan(row.start, row.end) : fmtDate(row.end), room, 11);
      // Where its date ends, so a lead or lag label beside it can start after it.
      if (label) geo.clearRight = cx + 19 + text.width(label, 11);
      if (label) regions.body.push({ t: 'text', x: cx + 19, y: cy, s: label, size: 11, fill: pal.ink2 });
      // On All projects, whose milestone it is, beside its date in the project's color (FEAT-009).
      const whereX = cx + 19 + (label ? text.width(label, 11) + 8 : 0);
      const where = showWhere && row.where ? text.truncate(row.where, totalW - whereX, 10.5) : '';
      if (where) {
        regions.body.push({ t: 'text', x: whereX, y: cy, s: where, size: 10.5, fill: row.color, name: `Where: ${row.where}` });
        geo.clearRight = whereX + text.width(where, 10.5);
      }
      if (spareText) addSpare((geo.clearRight ?? cx + 12) + 8, cy, geo);
      return;
    }
    const geo = { left: x, right: x + w, cy: barY + barH / 2 };
    geometry.set(row.key, geo);
    // Clear of an arrow leaving the bar's end, which turns 7px past it.
    if (spareText) addSpare(x + w + 11, geo.cy, geo);
    if (row.kind === 'summary') {
      regions.body.push({ t: 'rect', x, y: barY + 3, w, h: 9, r: 2, fill: faded(pal.summary), ...base, name: `Summary: ${row.label}` });
      return;
    }
    if (row.kind === 'project') {
      regions.body.push({ t: 'rect', x, y: barY, w, h: barH, r: 4, fill: mix(row.color, pal.surface, 0.68), ...base, name: `Project: ${row.label}` });
      if (row.progress > 0) regions.body.push({ t: 'rect', x, y: barY, w: Math.max(4, w * row.progress / 100), h: barH, r: 4, fill: row.color, ...base, name: `Progress: ${row.label}` });
      return;
    }
    if (row.kind === 'external') {
      regions.body.push({ t: 'rect', x, y: barY, w, h: barH, r: 4, fill: mix(row.color, pal.surface, row.faded ? 0.94 : 0.86), stroke: isCritical ? pal.critical : faded(row.color), strokeWidth: isCritical ? 1.6 : 1.2, dash: '4 3', ...base, name: `External: ${row.label}` });
      return;
    }
    regions.body.push({
      t: 'rect', x, y: barY, w, h: barH, r: 4, fill: mix(row.color, pal.surface, row.faded ? 0.88 : 0.68),
      stroke: pathColor ?? undefined, strokeWidth: pathColor ? 1.5 : undefined,
      ...base, drag: row.drag, name: row.label,
    });
    if (row.progress > 0) {
      regions.body.push({
        t: 'rect', x, y: barY, w: Math.max(4, w * row.progress / 100), h: barH, r: 4,
        fill: faded(row.color), stroke: pathColor ?? undefined, strokeWidth: pathColor ? 1.5 : undefined,
        ...base, drag: row.drag, name: `Progress: ${row.label}`,
      });
    }
  });

  // ---- dependency arrows ----
  const routes = [];
  const broken = []; // over the others, so a broken link is never hidden under one
  const lags = []; // labeled after every arrow is known, so they can keep apart
  for (const link of links) {
    const a = geometry.get(link.from);
    const b = geometry.get(link.to);
    if (!a || !b) continue;
    const fromRight = link.type === 'FS' || link.type === 'FF';
    const toLeft = link.type === 'FS' || link.type === 'SS';
    const x1 = fromRight ? a.right : a.left;
    const x2 = toLeft ? b.left : b.right;
    const y1 = a.cy;
    const y2 = b.cy;
    const out = fromRight ? 7 : -7;
    const inn = toLeft ? -7 : 7;
    const exitX = x1 + out;
    const enterX = x2 + inn;
    let points;
    if (rowIndex.get(link.from) === rowIndex.get(link.to)) continue;
    if (link.onlyPointed && !pointPaths) continue;
    const clear = toLeft ? exitX <= x2 - 3 : exitX >= x2 + 3;
    if (clear && fromRight === toLeft) {
      points = [[x1, y1], [exitX, y1], [exitX, y2], [x2, y2]];
    } else if (fromRight !== toLeft) {
      // Same-side exits (FF, SS) wrap around on the outer side of both bars.
      const edge = fromRight ? Math.max(x1, x2) + 8 : Math.min(x1, x2) - 8;
      points = [[x1, y1], [edge, y1], [edge, y2], [x2, y2]];
    } else {
      const down = y2 > y1 ? 1 : -1;
      const midY = rowY(rowIndex.get(link.to)) + (down > 0 ? 0 : ROW);
      points = [[x1, y1], [exitX, y1], [exitX, midY], [enterX, midY], [enterX, y2], [x2, y2]];
    }
    const isCritical = showCritical && link.critical;
    const onPhase = !isCritical && showPhases && link.phase ? phaseColor(pal, link.phase) : null;
    const broke = showConflicts && link.conflict;
    const pointColor = pointPaths && link.pointPhase && !isCritical && !broke ? phaseColor(pal, link.pointPhase) : null;
    if (link.onlyPointed) {
      if (pointColor) pointed.push({ t: 'route', points, arrow: true, width: 1.5, stroke: pointColor, paths: link.pathsOf });
      continue;
    }
    if (showLags && link.lag) {
      const s = `${link.lag < 0 ? '−' : '+'}${shortDuration(Math.abs(link.lag), link.lagUnit)}`;
      const color = broke ? pal.conflict : isCritical ? pal.critical : onPhase ? onPhase : link.cross ? pal.cross : pal.ink2;
      // Beside a milestone's right side, a label goes past the milestone's date.
      const right1 = fromRight ? (a.clearRight ?? x1) : x1;
      const right2 = toLeft ? x2 : (b.clearRight ?? x2);
      lags.push({ link, s, w: text.width(s, 10, 600) + 6, color, x1, y1, x2, y2, right1, right2, exitX, fromRight, toLeft });
    }
    if (broke) {
      broken.push({ t: 'route', points, arrow: true, width: 1.6, stroke: pal.conflict, dash: '2 2', conflict: true });
      continue;
    }
    routes.push({
      t: 'route', points, arrow: true, width: isCritical || onPhase ? 1.5 : 1.1,
      stroke: isCritical ? pal.critical : onPhase ? onPhase : link.cross ? pal.cross : pal.link,
      dash: link.cross ? '4 3' : undefined,
    });
    if (pointColor) pointed.push({ t: 'route', points, arrow: true, width: 1.5, stroke: pointColor, paths: link.pathsOf });
  }
  regions.body.push(...cutMarks, ...routes, ...pointed, ...broken, ...lagLabelsFor(lags, pal, labelWidth + 2, totalW - 2), ...rings);

  // ---- today ----
  if (todayN >= startN && todayN <= endN) {
    const x = X(todayN) + ppd / 2;
    regions.body.push({ t: 'line', x1: x, y1: rowsTop, x2: x, y2: rowsBottom, stroke: pal.today, width: 1.2, dash: '3 3' });
    regions.head.push({ t: 'rect', x: x - 20, y: top + HEAD - 15, w: 40, h: 14, r: 3, fill: pal.today });
    regions.head.push({ t: 'text', x, y: top + HEAD - 8, s: 'Today', size: 10, weight: 600, fill: pal.surface, anchor: 'middle' });
  }

  // ---- legend (exports only; the screen uses an HTML legend) ----
  if (legend) {
    const y = rowsBottom + 18;
    let x = 0;
    const sample = rows.find((r) => r.kind === 'task' || r.kind === 'project')?.color ?? pal.ink2;
    const addText = (s) => {
      regions.foot.push({ t: 'text', x, y, s, size: 11, fill: pal.ink2 });
      x += text.width(s, 11) + 18;
    };
    regions.foot.push({ t: 'rect', x, y: y - 4, w: 11, h: 8, r: 2, fill: sample });
    regions.foot.push({ t: 'rect', x: x + 11, y: y - 4, w: 11, h: 8, r: 2, fill: mix(sample, pal.surface, 0.68) });
    x += 27;
    addText('Done / remaining');
    if (showCritical) {
      regions.foot.push({ t: 'rect', x, y: y - 4, w: 18, h: 8, r: 2, fill: pal.surface, stroke: pal.critical, strokeWidth: 1.5 });
      x += 23;
      addText(drivesLabel ?? 'Critical path');
    }
    if (rows.some((r) => r.spare)) {
      regions.foot.push({ t: 'text', x, y, s: 'Nd spare', size: 10.5, weight: 600, fill: pal.spare });
      x += text.width('Nd spare', 10.5, 600) + 5;
      addText('could move it later');
    }
    if (rows.some((r) => r.faded)) {
      regions.foot.push({ t: 'rect', x, y: y - 4, w: 18, h: 8, r: 2, fill: mix(sample, pal.surface, 0.88) });
      x += 23;
      addText("Faded: can't move it");
    }
    if (showPhases) {
      for (const phase of phasesIn(rows)) {
        regions.foot.push({ t: 'rect', x, y: y - 4, w: 18, h: 8, r: 2, fill: pal.surface, stroke: phaseColor(pal, phase), strokeWidth: 1.5 });
        x += 23;
        addText(`${phase.name} path`);
      }
    }
    regions.foot.push({ t: 'diamond', cx: x + 5, cy: y, r: 5, fill: sample });
    x += 15;
    addText('Milestone');
    if (showConflicts && rows.some((r) => r.conflict)) {
      regions.foot.push(...conflictBadge(x + 7, y, pal));
      x += 19;
      addText('Conflict');
    }
    if (holidayRuns.length) {
      regions.foot.push({ t: 'rect', x, y: y - 5, w: 14, h: 10, r: 2, fill: pal.holiday, stroke: pal.holidayMark, strokeWidth: 0.8 });
      x += 19;
      addText('Holiday');
    }
    if (links.some((l) => l.cross)) {
      regions.foot.push({ t: 'line', x1: x, y1: y, x2: x + 18, y2: y, stroke: pal.cross, width: 1.2, dash: '4 3' });
      x += 23;
      addText('Cross-project link');
    }
    if (showBaseline) {
      regions.foot.push({ t: 'rect', x, y: y - 1.5, w: 18, h: 3, r: 1, fill: pal.baseline });
      x += 23;
      addText('Baseline');
    }
    regions.foot.push({ t: 'line', x1: x + 4, y1: y - 7, x2: x + 4, y2: y + 7, stroke: pal.today, width: 1.2, dash: '3 3' });
    x += 13;
    addText('Today');
    // Says what this chart leaves out, such as hidden tasks, so a slide doesn't pass for the whole plan.
    if (note) addText(note);
  }

  return {
    width: totalW,
    height: totalH,
    regions,
    geometry: { labelWidth, top, head: HEAD, rowsTop, rowH: ROW, ppd, startN, totalW, totalH, rowsBottom },
    // Where each row's bar or milestone sits, { left, right, cy } by row key, for the
    // screen's drag-to-link dot (FEAT-013).
    bars: geometry,
    xToDate: (px) => fromN(Math.floor(startN + (px - labelWidth) / ppd)),
  };
}

export const allPrimitives = (layout) => {
  const { top, body, labels, corner, head, foot } = layout.regions;
  return [...top, ...body, ...labels, ...head, ...corner, ...foot];
};

// ---- conflicts --------------------------------------------------------------

// For each task, the links it breaks: the tasks it's too late for, and the tasks
// that make it later than its firm links allow. Worked out once per data load.
const conflictCache = new WeakMap();
function conflictIndex(state) {
  if (conflictCache.has(state)) return conflictCache.get(state);
  const byId = new Map(state.projects.flatMap((p) => p.tasks.map((t) => [t.id, t])));
  const tooLateFor = new Map();
  for (const task of byId.values()) {
    const c = task.computed;
    for (const predId of c.conflicts ?? []) {
      if (c.links?.find((l) => l.taskId === predId)?.firm) continue; // the successor is the late one
      if (!tooLateFor.has(predId)) tooLateFor.set(predId, []);
      tooLateFor.get(predId).push(task.name);
    }
  }
  const index = { byId, tooLateFor };
  conflictCache.set(state, index);
  return index;
}

const quoted = (names) => names.map((n) => `"${n}"`).join(', ');

// Tooltip lines about broken links, for the task on either side of one.
export function conflictLines(task, state) {
  const { byId, tooLateFor } = conflictIndex(state);
  const c = task.computed;
  const lines = [];
  const firm = (c.conflicts ?? []).filter((id) => c.links?.find((l) => l.taskId === id)?.firm);
  const held = (c.conflicts ?? []).filter((id) => !firm.includes(id));
  const name = (id) => byId.get(id)?.name;
  if (held.length) lines.push(`! Conflicts with ${quoted(held.map(name).filter(Boolean))}, which ${held.length > 1 ? 'finish' : 'finishes'} too late for it`);
  if (firm.length) lines.push(`! Later than its firm link to ${quoted(firm.map(name).filter(Boolean))} allows`);
  if (tooLateFor.has(task.id)) lines.push(`! Too late for ${quoted(tooLateFor.get(task.id))}`);
  return lines;
}

// Whether the link from a predecessor into a task is broken.
const brokenLink = (task, predId) => (task.computed.conflicts ?? []).includes(predId);

// Whether a task's bar gets the mark: one of its own links is broken. A summary only
// has its own on a firm link, since other links hold on its subtasks.
export const hasConflict = (task) => (task.computed.conflicts ?? []).length > 0;

// Either side of a broken link, for charts without arrows to show the other side.
export const inConflict = (task, state) => hasConflict(task) || conflictIndex(state).tooLateFor.has(task.id);

// ---- row builders -----------------------------------------------------------

function tipFor(task, state, projectName) {
  const c = task.computed;
  const when = c.start === c.end ? fmtDate(c.start, true) : `${fmtDate(c.start)} – ${fmtDate(c.end, true)}`;
  const dayName = task.durationUnit === 'calendar' ? 'calendar day' : 'day';
  const lines = [task.name];
  if (projectName) lines.push(projectName);
  lines.push(`${when}${task.milestone ? '' : ` · ${plural(c.duration, dayName)}`}`);
  lines.push(`${c.progress}% complete${task.pocName ? ` · POC: ${task.pocName}` : ''}`);
  lines.push(...conflictLines(task, state));
  if (c.float < 0 && c.status !== 'complete') lines.push(`${plural(-c.float, dayName)} behind`);
  else if (c.critical) lines.push('On the critical path');
  else if (c.float > 0 && c.status !== 'complete') lines.push(`${plural(c.float, dayName)} of float`);
  return lines.join('\n');
}

// Lead and lag labels, over the arrows so they stay readable. A label normally sits where
// its arrow reaches the waiting task. Arrows into the same side of a task share that end,
// so their labels go where each arrow leaves its predecessor instead, or for arrows that
// share both ends, beside the arrow's upright part. Labels that would still touch are
// moved along, away from the bar they belong to.
function lagLabelsFor(lags, pal, minX, maxX) {
  const tally = (list, key) => list.reduce((m, l) => m.set(key(l), (m.get(key(l)) ?? 0) + 1), new Map());
  const endOf = (l) => `${l.link.to}|${l.toLeft}`;
  const startOf = (l) => `${l.link.from}|${l.fromRight}`;
  const ends = tally(lags, endOf);
  // Only labels that can't go at their arrow's end compete for its start.
  const starts = tally(lags.filter((l) => ends.get(endOf(l)) > 1), startOf);
  const H = 12;
  const placed = [];
  const out = [];
  for (const l of lags) {
    let x;
    let y;
    let away; // which way to move along if it touches another
    if (ends.get(endOf(l)) === 1) {
      x = l.toLeft ? l.x2 - 5 - l.w : l.right2 + 5;
      y = l.y2 - 15;
      away = l.toLeft ? -1 : 1;
    } else if (starts.get(startOf(l)) === 1) {
      // Above the line where it leaves, or below if the arrow turns up through that spot.
      x = l.fromRight ? l.right1 + (l.right1 === l.x1 ? 9 : 5) : l.x1 - 9 - l.w;
      y = l.y2 > l.y1 ? l.y1 - 15 : l.y1 + 3;
      away = l.fromRight ? 1 : -1;
    } else {
      x = l.exitX + 4;
      y = (l.y1 + l.y2) / 2 - H / 2;
      away = 1;
    }
    const touches = (box) => placed.some((p) => box.x < p.x + p.w + 2 && p.x < box.x + box.w + 2 && box.y < p.y + H && p.y < box.y + H);
    // Kept inside the chart, where the names column or the edge would cut it off.
    const inside = () => {
      x = Math.min(Math.max(x, minX), maxX - l.w);
    };
    inside();
    for (let i = 0; i < 20 && touches({ x, y, w: l.w }); i++) {
      x += away * (l.w + 3);
      inside();
    }
    placed.push({ x, y, w: l.w });
    out.push({ t: 'rect', x, y, w: l.w, h: H, r: 3, fill: pal.surface, stroke: l.color, strokeWidth: 0.8, name: `Lag ${l.s}` });
    out.push({ t: 'text', x: x + l.w / 2, y: y + H / 2, s: l.s, size: 10, weight: 600, fill: l.color, anchor: 'middle', name: `Lag ${l.s} text` });
  }
  return out;
}

// Day numbers in runs of consecutive days, earliest first.
function runsOf(days) {
  const runs = [];
  for (const n of [...new Set(days)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && n === last.to + 1) last.to = n;
    else runs.push({ from: n, to: n });
  }
  return runs;
}

const rowKind = (task) => (task.computed.isSummary ? 'summary' : task.milestone ? 'milestone' : 'task');

function taskRow(task, project, colorFn, state, extra = {}) {
  const c = task.computed;
  return {
    key: task.id,
    task: task.id,
    label: task.name,
    wbs: c.wbs,
    depth: c.depth,
    kind: rowKind(task),
    start: c.start,
    end: c.end,
    progress: c.progress,
    color: colorFn(project.color),
    poc: task.pocName,
    critical: c.critical,
    baseline: project.baseline?.tasks?.[task.id],
    drag: !c.isSummary && c.status !== 'complete',
    conflict: hasConflict(task),
    tip: tipFor(task, state),
    ...extra,
  };
}

// The "paths" mark on a project's name row on All projects (D-086): pointing at the row
// shows the project's phase paths; clicking the mark keeps them on, or lets them go.
// Drawn only on screen.
function pathsMark(right, cy, row, pal, text) {
  const s = 'paths';
  const { kept } = row.paths;
  const w = text.width(s, 10.5, kept ? 700 : 500) + 10;
  const x = right - w;
  const key = row.key.slice('project:'.length);
  const tip = kept ? 'Phase paths kept on. Click to show them only while pointing here' : "Click to keep this project's phase paths on";
  const hit = { task: `paths:${key}`, tip };
  return {
    w,
    prims: [
      { t: 'rect', x, y: cy - 8, w, h: 16, r: 8, fill: kept ? pal.surface : 'transparent', stroke: kept ? pal.ink2 : pal.grid, strokeWidth: 0.8, ...hit, name: `Phase paths: ${row.label}`, skipPptx: true },
      { t: 'text', x: x + w / 2, y: cy, s, size: 10.5, weight: kept ? 700 : 500, fill: kept ? pal.ink : pal.ink3, anchor: 'middle', ...hit, name: `Phase paths mark: ${row.label}`, skipPptx: true },
    ],
  };
}

// The eye button that hides a task from the charts, beside its name. It's drawn only on
// screen; the stylesheet keeps it faint until the names column is pointed at.
function eyeButton(x, cy, row, pal) {
  const shape = { fill: 'none', hide: true };
  return [
    { t: 'route', points: [[x, cy], [x + 4, cy - 4], [x + 10, cy - 4], [x + 14, cy], [x + 10, cy + 4], [x + 4, cy + 4], [x, cy]], stroke: pal.ink2, width: 1.2, ...shape },
    { t: 'diamond', cx: x + 7, cy, r: 2, fill: pal.ink2, hide: true },
    { t: 'rect', x: x - 3, y: cy - 8, w: 20, h: 16, fill: 'transparent', task: `hide:${row.key}`, tip: 'Hide on the charts', hide: true, name: `Hide ${row.label}` },
  ];
}

// The eye on a project's row on All projects (FEAT-017): hides the whole project, with the
// same saved "Hide from All projects" as its settings (D-135). A hidden project brought
// back with "Show N hidden projects" has its eye struck through, to show it again.
function projectEyeButton(x, cy, row, pal) {
  const id = row.key.slice('project:'.length);
  const { hidden } = row.projectEye;
  const shape = { fill: 'none', hide: true };
  return [
    { t: 'route', points: [[x, cy], [x + 4, cy - 4], [x + 10, cy - 4], [x + 14, cy], [x + 10, cy + 4], [x + 4, cy + 4], [x, cy]], stroke: pal.ink2, width: 1.2, ...shape },
    { t: 'diamond', cx: x + 7, cy, r: 2, fill: pal.ink2, hide: true },
    ...(hidden ? [{ t: 'route', points: [[x, cy + 6], [x + 14, cy - 6]], stroke: pal.ink2, width: 1.2, ...shape }] : []),
    {
      t: 'rect', x: x - 3, y: cy - 8, w: 20, h: 16, fill: 'transparent', task: `${hidden ? 'showproject' : 'hideproject'}:${id}`, hide: true,
      tip: hidden ? 'Show on All projects again' : 'Hide this project from All projects (saved, as in its settings)',
      name: `${hidden ? 'Show' : 'Hide'} project ${row.label}`,
    },
  ];
}

// "phases ▾" on a project's row on All projects (D-136): opens the list to hide or show each
// of its phases. Bold while some are hidden; just "▾" where the names column is narrow.
// Drawn only on screen.
function phasesMark(right, cy, row, pal, text, narrow) {
  const id = row.key.slice('project:'.length);
  const hiddenCount = row.phaseList.filter((p) => p.hidden).length;
  const s = narrow ? '▾' : 'phases ▾';
  const weight = hiddenCount ? 700 : 500;
  const w = text.width(s, 10.5, weight) + 6;
  const x = right - w;
  const tip = hiddenCount ? `Hide or show each phase (${hiddenCount} hidden)` : 'Hide or show each phase';
  const hit = { task: `phases:${id}`, tip, skipPptx: true };
  return {
    w,
    prims: [
      { t: 'rect', x, y: cy - 8, w, h: 16, fill: 'transparent', ...hit, name: `Phases of ${row.label}` },
      { t: 'text', x: x + w / 2, y: cy, s, size: 10.5, weight, fill: pal.selected, anchor: 'middle', ...hit, name: `Phases list: ${row.label}` },
    ],
  };
}

// The ↺ beside a linked row that was dragged somewhere else, which puts it back by its
// task. Drawn only on screen.
function backButton(x, cy, row, pal) {
  return [
    { t: 'text', x: x + 7, y: cy, s: '↺', size: 14, weight: 600, fill: pal.selected, anchor: 'middle', name: `Put back ${row.label}` },
    { t: 'rect', x: x - 3, y: cy - 9, w: 20, h: 18, fill: 'transparent', task: `unplace:${row.key}`, tip: 'Put it back by its task', name: `Put back ${row.label} (button)` },
  ];
}

const childrenByParent = (project) => {
  const childrenOf = new Map();
  for (const task of project.tasks) {
    const key = task.parentId || '';
    if (!childrenOf.has(key)) childrenOf.set(key, []);
    childrenOf.get(key).push(task);
  }
  return childrenOf;
};

// Tasks in outline order, skipping anything under a collapsed summary, and hidden tasks
// with everything under them.
export function orderedTasks(project, collapsed = new Set(), hidden = new Set()) {
  const childrenOf = childrenByParent(project);
  const out = [];
  const walk = (key) => {
    for (const task of childrenOf.get(key) ?? []) {
      if (hidden.has(task.id)) continue;
      out.push(task);
      if (!collapsed.has(task.id)) walk(task.id);
    }
  };
  walk('');
  return out;
}

// The project's hidden tasks, with everything under them.
export function hiddenIn(project, hidden) {
  const out = new Set();
  if (!hidden?.size) return out;
  const childrenOf = childrenByParent(project);
  const add = (task) => {
    out.add(task.id);
    for (const child of childrenOf.get(task.id) ?? []) add(child);
  };
  for (const task of project.tasks) if (hidden.has(task.id)) add(task);
  return out;
}

// The dates a summary covers counting only its subtasks that aren't hidden: undefined when
// none of them are, null when all of them are.
export function visibleSpan(task, project, hiddenAll) {
  if (!task.computed.isSummary || !hiddenAll.size) return undefined;
  const childrenOf = childrenByParent(project);
  let anyHidden = false;
  const leaves = [];
  const walk = (id) => {
    for (const child of childrenOf.get(id) ?? []) {
      if (hiddenAll.has(child.id)) anyHidden = true;
      else if (child.computed.isSummary) walk(child.id);
      else if (child.computed.start) leaves.push(child.computed);
    }
  };
  walk(task.id);
  if (!anyHidden) return undefined;
  if (!leaves.length) return null;
  return { start: leaves.map((c) => c.start).sort()[0], end: leaves.map((c) => c.end).sort().at(-1) };
}

// A phase's color comes from its place among the project's phases, so it stays put when
// other phases are hidden or have no path of their own.
export const phaseColor = (pal, phase) => pal.phases[phase.slot % pal.phases.length];

// The phases with a path of their own on these rows, in order, for a legend.
export function phasesIn(rows) {
  const seen = new Map();
  for (const row of rows) if (row.phase && !row.critical && !seen.has(row.phase.id)) seen.set(row.phase.id, row.phase);
  return [...seen.values()].sort((a, b) => a.slot - b.slot);
}

// The phase whose own finish a task drives, where it isn't on the project's path already.
function phaseFor(task, phases) {
  const c = task.computed;
  return c.drivesPhase && !c.critical ? phases.get(c.drivesPhase) ?? null : null;
}

// What drives a target (TASK-011): `drives` is { target, spare } from the scheduler. A task
// with no spare days drives the target's finish and is drawn red with it; one with some
// gets "5d spare" (D-106); one that can't move it at all is faded (D-097). Tooltips say
// which, and how to pick another target (D-095).
const isPoint = (task) => !!task.milestone && !((task.duration | 0) > 1);
export const drivesPath = (drives, id) => !!drives && (id === drives.target || (drives.spare.has(id) && drives.spare.get(id) <= 0));
function withDrives(row, task, drives, targetName) {
  if (!drives) return row;
  const c = task.computed;
  const unit = task.durationUnit === 'calendar' && !isPoint(task) ? 'calendar' : 'working';
  const dayName = unit === 'calendar' ? 'calendar day' : 'day';
  const days = drives.spare.get(task.id);
  const more = '\nShift-click to show what drives this instead';
  if (task.id === drives.target) return { ...row, critical: !c.isSummary, target: true, tip: `${row.tip}\nThe target: what drives its finish is in red` };
  if (days === undefined) return { ...row, critical: false, faded: true, phase: null, pointPhase: null, tip: `${row.tip}\nCan't move ${targetName}'s finish${more}` };
  if (days <= 0) return { ...row, critical: !c.isSummary, tip: `${row.tip}\nDrives ${targetName}'s finish${more}` };
  return {
    ...row,
    critical: false,
    ...(c.isSummary ? {} : { spare: { days, unit } }),
    tip: `${row.tip}\n${plural(days, dayName)} spare before it moves ${targetName}'s finish${more}`,
  };
}
const targetNameIn = (state, drives) => {
  for (const p of state.projects) {
    const t = p.tasks.find((x) => x.id === drives?.target);
    if (t) return t.name;
  }
  return '';
};

// Other projects' tasks on a project's own chart (FEAT-012) sit right next to the task
// they link with: above the first task that waits on one, or below the first task one
// waits on (D-077, D-078). `places` are the rows dragged somewhere else in this browser,
// in order, as { id, after }: right below task `after`, or first on the chart for ''.
// A place whose task isn't shown (deleted, hidden or folded away) is skipped, and the
// row goes back to its own place (D-092). With `drives`, the chart shows what drives a
// target (TASK-011, D-098), through its own tasks and the linked rows on it (D-105).
export function projectRows(project, state, colorFn, collapsed = new Set(), hidden = new Set(), places = [], drives = null) {
  const targetName = targetNameIn(state, drives);
  const hiddenAll = hiddenIn(project, hidden);
  const phases = new Map(project.tasks.filter((t) => !t.parentId && t.computed.isSummary)
    .map((t, slot) => [t.id, { id: t.id, name: t.name, slot }]));
  const visible = orderedTasks(project, collapsed, hiddenAll);
  const shown = new Set(visible.map((t) => t.id));
  const rows = visible.map((task) => {
    const fit = visibleSpan(task, project, hiddenAll);
    const phase = phaseFor(task, phases);
    return withDrives(taskRow(task, project, colorFn, state, {
      ...(phase ? { phase, tip: `${tipFor(task, state)}\nDrives ${phase.name}'s finish` } : {}),
      collapsible: task.computed.isSummary,
      collapsed: collapsed.has(task.id),
      hideable: true,
      ...(fit !== undefined ? { fit } : {}),
    }), task, drives, targetName);
  });

  const taskIndex = new Map();
  const projectOf = new Map();
  for (const p of state.projects) {
    for (const t of p.tasks) {
      taskIndex.set(t.id, t);
      projectOf.set(t.id, p);
    }
  }

  const links = [];
  const externals = new Map();
  // Where each other project's task sits by itself: the first of this project's rows it
  // links with, and which side of it.
  const position = new Map(visible.map((t, i) => [t.id, i]));
  const anchors = new Map();
  const anchor = (externalId, ownId, side) => {
    const was = anchors.get(externalId);
    if (!was || position.get(ownId) < position.get(was.taskId)) anchors.set(externalId, { taskId: ownId, side });
  };
  const addExternal = (task, direction, ownId, side) => {
    anchor(task.id, ownId, side);
    if (externals.has(task.id)) return;
    const owner = projectOf.get(task.id);
    externals.set(task.id, withDrives({
      ...taskRow(task, owner, colorFn, state),
      kind: 'external',
      external: true,
      wbs: '',
      depth: 0,
      drag: false,
      baseline: null,
      critical: false, // drawn red only on the path to a target
      label: `${owner.name} › ${task.name}`,
      tip: `${direction}\n${tipFor(task, state, owner.name)}`,
    }, task, drives, targetName));
  };

  for (const task of project.tasks) {
    if (!shown.has(task.id)) continue;
    for (const dep of task.deps) {
      const pred = taskIndex.get(dep.taskId);
      if (!pred) continue;
      const cross = projectOf.get(pred.id).id !== project.id;
      if (cross) addExternal(pred, 'This project depends on it', task.id, 'above');
      if (cross || shown.has(pred.id)) {
        const phase = !cross && phaseFor(pred, phases);
        const samePhase = phase && phaseFor(task, phases)?.id === phase.id ? phase : null;
        const critical = drives ? drivesPath(drives, pred.id) && drivesPath(drives, task.id) : pred.computed.critical && task.computed.critical;
        links.push({ from: pred.id, to: task.id, type: dep.type, lag: dep.lag | 0, lagUnit: dep.lagUnit, cross, critical, phase: samePhase, conflict: brokenLink(task, pred.id) });
      }
    }
  }
  for (const other of state.projects) {
    if (other.id === project.id) continue;
    for (const task of other.tasks) {
      for (const dep of task.deps) {
        if (!shown.has(dep.taskId)) continue;
        addExternal(task, 'Depends on this project', dep.taskId, 'below');
        const critical = drivesPath(drives, dep.taskId) && drivesPath(drives, task.id);
        links.push({ from: dep.taskId, to: task.id, type: dep.type, lag: dep.lag | 0, lagUnit: dep.lagUnit, cross: true, critical, conflict: brokenLink(task, dep.taskId) });
      }
    }
  }
  return { rows: placeLinkedRows(rows, externals, anchors, places, shown), links };
}

// Puts the other projects' rows among this project's own. Right after a task come the
// rows dragged below it, then the rows that wait on it; the rows it waits on come right
// before it. Dragged rows are marked `moved`, for the ↺ that puts them back. Each row's
// `side` says which of this project's rows it goes with: the one after it ('above'), the
// one before it ('below'), or none ('top', dragged to the very top).
function placeLinkedRows(rows, externals, anchors, places, shown) {
  const above = new Map();
  const below = new Map();
  const kept = new Map();
  const add = (map, key, row) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  };
  const placed = new Set();
  for (const { id, after } of places) {
    const row = externals.get(id);
    if (!row || placed.has(id) || (after !== '' && !shown.has(after))) continue;
    placed.add(id);
    add(kept, after, { ...row, moved: true, side: after === '' ? 'top' : 'below' });
  }
  for (const [id, row] of externals) {
    if (placed.has(id)) continue;
    const { taskId, side } = anchors.get(id);
    add(side === 'above' ? above : below, taskId, { ...row, side });
  }
  const out = [...(kept.get('') ?? [])];
  for (const row of rows) {
    out.push(...(above.get(row.key) ?? []), row, ...(kept.get(row.key) ?? []), ...(below.get(row.key) ?? []));
  }
  return out;
}

// One group per project: the rollup bar, then anything worth seeing at this level.
// `projects` is the ones on show; `state` stays whole, for looking up any task.
// "CSP V3 · Phase 1": a milestone's project and the top-level task (phase) above it, if any,
// so two projects' milestones with the same name can be told apart on All projects (FEAT-009).
export function whereIn(project, task) {
  const byId = new Map(project.tasks.map((t) => [t.id, t]));
  let top = task;
  while (top.parentId && byId.has(top.parentId)) top = byId.get(top.parentId);
  return top !== task && top.computed.isSummary ? `${project.name} · ${top.name}` : project.name;
}

// detail chooses the rows (Key items or All tasks); links chooses the arrows between them
// (FEAT-014, D-070): 'none', 'cross' (between projects) or 'all'. Hidden tasks (FEAT-015) leave
// with everything under them, in both details; a project's own bar keeps its real dates (D-088).
// Every task row has the eye, in Key items too (D-138, D-137), and each project's row has
// its own eye and its "phases ▾" list (FEAT-017).
// path is the Critical path control (D-085): 'off', 'each', every project's own path, or
// 'portfolio', what drives a target (TASK-011): `drives` from the scheduler, or null
// while no target is picked. The path to it joins Key items, with the target itself.
// keptPaths: projects whose phase paths stay on (D-086). Other projects' phase paths come
// as `pointPhase`, drawn only while their name row is pointed at (layoutGantt's pointPaths).
// While a path is on, its tasks join Key items (D-073), and its arrows are drawn unless
// Links is None.
export function portfolioRows(state, colorFn, {
  detail = 'key', links: linkChoice = 'cross', path = 'off', keptPaths = new Set(), collapsed = new Set(), projects = state.projects,
  hidden = new Set(), drives: driving = null,
} = {}) {
  const rows = [];
  const links = [];
  const drives = path === 'portfolio' ? driving : null;
  const targetName = targetNameIn(state, drives);
  const crossIds = new Set(state.crossLinks.flatMap((l) => [l.fromTaskId, l.toTaskId]));
  const shown = new Set();
  const each = path === 'each';
  const phasesOf = new Map(projects.map((project) => [project.id, new Map(project.tasks.filter((t) => !t.parentId && t.computed.isSummary)
    .map((t, slot) => [t.id, { id: t.id, name: `${project.name} · ${t.name}`, slot }]))]));
  for (const project of projects) {
    const s = project.summary;
    const isCollapsed = collapsed.has(project.id);
    const phases = phasesOf.get(project.id);
    const kept = keptPaths.has(project.id);
    const hasPaths = project.tasks.some((t) => phaseFor(t, phases));
    rows.push({
      key: `project:${project.id}`,
      task: `project:${project.id}`,
      label: project.name,
      depth: 0,
      kind: 'project',
      start: s.start,
      end: s.end,
      progress: s.progress,
      color: colorFn(project.color),
      poc: project.owner,
      collapsible: true,
      collapsed: isCollapsed,
      paths: hasPaths ? { kept } : null,
      projectEye: { hidden: !!project.hidden },
      phaseList: project.tasks.filter((t) => phases.has(t.id)).map((t) => ({ id: t.id, name: t.name, hidden: hidden.has(t.id) })),
      tip: `${project.name}\n${s.start ? `${fmtDate(s.start)} – ${fmtDate(s.end, true)}` : 'No dates yet'}\n${s.progress}% complete · ${plural(s.taskCount, 'task')}`,
    });
    if (isCollapsed) continue;
    const hiddenAll = hiddenIn(project, hidden);
    for (const task of orderedTasks(project, new Set(), hiddenAll)) {
      const c = task.computed;
      const phase = phaseFor(task, phases);
      const keep = detail === 'all'
        ? true
        : (!c.isSummary && (task.milestone || crossIds.has(task.id) || task.onTimeline || (each && c.critical) || (kept && !!phase) || drivesPath(drives, task.id)))
          || task.id === drives?.target;
      if (!keep) continue;
      shown.add(task.id);
      const fit = visibleSpan(task, project, hiddenAll);
      const tip = tipFor(task, state, project.name);
      const marks = !phase ? {} : kept
        ? { phase, tip: `${tip}
Drives ${phase.name}'s finish` }
        : { pointPhase: phase, pathsOf: project.id };
      const row = withDrives(taskRow(task, project, colorFn, state, {
        wbs: '', depth: 1, drag: false, baseline: null, tip, hideable: true, ...(fit !== undefined ? { fit } : {}), ...marks,
      }), task, drives, targetName);
      rows.push(task.milestone ? { ...row, where: whereIn(project, task) } : row);
    }
  }
  for (const project of linkChoice === 'none' ? [] : projects) {
    const phases = phasesOf.get(project.id);
    const kept = keptPaths.has(project.id);
    for (const task of project.tasks) {
      if (!shown.has(task.id)) continue;
      for (const dep of task.deps) {
        if (!shown.has(dep.taskId)) continue;
        const pred = project.tasks.find((t) => t.id === dep.taskId);
        const cross = !pred;
        const critical = drives
          ? drivesPath(drives, dep.taskId) && drivesPath(drives, task.id)
          : each && !cross && pred.computed.critical && task.computed.critical;
        const phase = !cross && phaseFor(pred, phases);
        const samePhase = phase && phaseFor(task, phases)?.id === phase.id ? phase : null;
        const link = { from: dep.taskId, to: task.id, type: dep.type, lag: dep.lag | 0, lagUnit: dep.lagUnit, cross, critical, conflict: brokenLink(task, dep.taskId) };
        if (linkChoice === 'all' || cross || critical || (kept && samePhase)) {
          links.push(kept && samePhase ? { ...link, phase: samePhase } : samePhase ? { ...link, pointPhase: samePhase, pathsOf: project.id } : link);
        } else if (samePhase) {
          // Drawn only while the project's name row is pointed at.
          links.push({ ...link, pointPhase: samePhase, pathsOf: project.id, onlyPointed: true });
        }
      }
    }
  }
  return { rows, links };
}
