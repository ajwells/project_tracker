// On-screen Gantt and timeline views. The header and label column stay pinned
// while the chart scrolls, by drawing each region as its own SVG.

import { api, ctx } from '../ctx.js';
import { fmtDate, fmtRange, fromN, h, hideTip, icon, plural, showTip, toast, toN } from '../util.js';
import { currentMode, makeText, PALETTES, projectColor, renderSvg, SCREEN_FONT, mix } from '../chart/core.js';
import { hiddenIn, layoutGantt, phaseColor, phasesIn, portfolioRows, projectRows } from '../chart/gantt.js';
import { layoutTimeline, portfolioGroups, projectGroups } from '../chart/timeline.js';
import { openExportDialog } from '../export.js';
import { heldEdit, previewEdit, proposeEdit } from '../held-edit.js';
import { dragToReorder } from '../reorder.js';
import { mountQuickLink } from '../quick-link.js';
import { drivesTo, findTarget, targetOptions } from '../drives.js';

const seg = (options, value, onChange, label) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
  options.map(([key, text]) => h('button', {
    type: 'button',
    'aria-pressed': String(value === key),
    onclick: () => onChange(key),
  }, text)));

const checkbox = (label, checked, onChange) => h('label', { class: 'check', style: { alignItems: 'center' } },
  h('input', { type: 'checkbox', checked, style: { marginTop: 0 }, onchange: (event) => onChange(event.target.checked) }), label);

function subtitleFor(project) {
  const s = project ? project.summary : portfolioSpan();
  const parts = [fmtRange(s.start, s.end)];
  if (project) parts.push(`${s.progress}% complete`);
  parts.push(`As of ${fmtDate(ctx.data.today, true)}`);
  return parts.join('  ·  ');
}

function portfolioSpan() {
  const dated = ctx.portfolioProjects().filter((p) => p.summary.start);
  return {
    start: dated.map((p) => p.summary.start).sort()[0] ?? null,
    end: dated.map((p) => p.summary.end).sort().at(-1) ?? null,
  };
}

// The hidden tasks themselves (not what's under them), in outline order: the project's own,
// or on All projects every project's on show, named "Project › Phase" (D-100).
const hiddenTasks = (project) => (project
  ? project.tasks.filter((t) => ctx.hidden.has(t.id)).map((t) => ({ id: t.id, name: t.name }))
  : ctx.portfolioProjects().flatMap((p) => p.tasks.filter((t) => ctx.hidden.has(t.id)).map((t) => ({ id: t.id, name: `${p.name} › ${t.name}` }))));

// The From / To picked for a project's charts, or null when both are Auto.
const windowOf = (project) => (project ? ctx.dateWindow.get(project.id) ?? null : null);

// What an export's legend says it leaves out: hidden tasks, counting everything under a
// hidden summary, and the picked dates.
function exportNote(project) {
  const parts = [];
  const count = (project ? [project] : ctx.portfolioProjects()).reduce((n, p) => n + hiddenIn(p, ctx.hidden).size, 0);
  if (count) parts.push(`${plural(count, 'task')} hidden`);
  const picked = windowOf(project);
  if (picked?.start && picked?.end) parts.push(fmtRange(picked.start, picked.end));
  else if (picked?.start) parts.push(`From ${fmtDate(picked.start, true)}`);
  else if (picked?.end) parts.push(`To ${fmtDate(picked.end, true)}`);
  return parts.length ? parts.join(' · ') : null;
}

// From and To boxes for a project's charts; empty is Auto. Typed dates apply on Enter, Tab
// or leaving the box, as in the task panel, and picked dates at once.
function windowFields(project) {
  if (!project) return null;
  const picked = windowOf(project) ?? {};
  const apply = (key, value) => {
    const next = { ...(windowOf(project) ?? {}), [key]: value || null };
    if (next.start && next.end && next.start > next.end) {
      toast('From has to be on or before To.', 'error');
      ctx.render();
      return;
    }
    if (next.start || next.end) ctx.dateWindow.set(project.id, next);
    else ctx.dateWindow.delete(project.id);
    ctx.render();
  };
  const box = (key, label) => {
    const value = picked[key] ?? '';
    const commit = (el) => {
      el.typing = false;
      if (el.value === value) return;
      if (el.value && !/^(19|[2-9]\d)\d\d-/.test(el.value)) {
        el.value = value;
        toast('Enter a date with a four-digit year.', 'error');
        return;
      }
      apply(key, el.value);
    };
    return h('label', { class: 'date-window' }, label, h('input', {
      type: 'date', value, 'data-window': key, 'aria-label': `${label} date for the chart`,
      onkeydown: (e) => {
        if (e.key === 'Enter' || (e.key === 'Tab' && e.target.typing)) commit(e.target);
        else if (/^\d$/.test(e.key) || ['Backspace', 'Delete', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.target.typing = true;
      },
      onchange: (e) => {
        if (!e.target.typing) commit(e.target);
      },
      onblur: (e) => {
        if (e.target.typing) commit(e.target);
      },
    }));
  };
  return h('span', { class: 'date-window-group' },
    box('start', 'From'),
    box('end', 'To'),
    picked.start || picked.end ? h('button', {
      class: 'btn', type: 'button', 'data-action': 'auto-dates', title: 'Fit the chart to its tasks again',
      onclick: () => {
        ctx.dateWindow.delete(project.id);
        ctx.render();
      },
    }, 'Auto') : null);
}

// "2 hidden": brings back one hidden task, or all of them.
function hiddenControl(project) {
  const tasks = hiddenTasks(project);
  if (!tasks.length) return null;
  return h('select', {
    class: 'hidden-tasks',
    'data-action': 'hidden',
    'aria-label': 'Hidden tasks',
    title: 'Tasks hidden from every chart, kept in this browser',
    onchange: (event) => {
      const value = event.target.value;
      if (value === '*') for (const t of tasks) ctx.hidden.delete(t.id);
      else ctx.hidden.delete(value);
      ctx.render();
    },
  },
  h('option', { value: '', selected: true, disabled: true }, `${tasks.length} hidden`),
  h('option', { value: '*' }, 'Show all'),
  ...tasks.map((t) => h('option', { value: t.id }, `Show ${t.name}`)));
}

const conflictKey = (pal) => h('span', {}, h('i', { class: 'conflict-key', style: { background: pal.conflict, color: pal.surface } }, '!'), 'Conflict');

// With a target (TASK-011), its red is named for it, with "Nd spare" and faded explained
// when the chart has them.
function ganttLegend(pal, color, showCritical, showBaseline, hasCross, hasConflicts, hasHolidays, phases = [], drives = null) {
  return h('div', { class: 'legend' },
    h('span', {}, h('i', { style: { background: `linear-gradient(90deg, ${color} 50%, ${mix(color, pal.surface, 0.68)} 50%)` } }), 'Done / remaining'),
    showCritical ? h('span', { 'data-legend': drives ? 'drives' : 'critical' }, h('i', { style: { border: `1.5px solid ${pal.critical}` } }), drives?.label ?? 'Critical path') : null,
    drives?.spare ? h('span', { 'data-legend': 'spare' }, h('b', { style: { color: pal.spare, fontSize: '11px', marginRight: '4px' } }, 'Nd spare'), 'could move it later') : null,
    drives?.faded ? h('span', { 'data-legend': 'faded' }, h('i', { style: { background: mix(color, pal.surface, 0.88) } }), "Faded: can't move it") : null,
    ...phases.map((p) => h('span', { 'data-phase': p.id }, h('i', { style: { border: `1.5px solid ${phaseColor(pal, p)}` } }), `${p.name} path`)),
    h('span', {}, h('i', { class: 'ms', style: { background: color } }), 'Milestone'),
    hasConflicts ? conflictKey(pal) : null,
    hasHolidays ? h('span', {}, h('i', { style: { background: pal.holiday, border: `1px solid ${pal.holidayMark}` } }), 'Holiday') : null,
    hasCross ? h('span', {}, h('i', { style: { height: 0, borderTop: `1.5px dashed ${pal.cross}`, borderRadius: 0 } }), 'Cross-project link') : null,
    showBaseline ? h('span', {}, h('i', { style: { height: '3px', background: pal.baseline } }), 'Baseline') : null,
    h('span', {}, h('i', { style: { width: 0, height: '12px', borderLeft: `1.5px dashed ${pal.today}`, borderRadius: 0 } }), 'Today'));
}

// ---- Gantt ------------------------------------------------------------------

// "Links: None · Between projects · All" on All projects (FEAT-014, D-070): which arrows
// are drawn, whatever Detail shows. Kept in this browser (D-110).
const linksChoice = () => h('span', { class: 'links-choice', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
  h('span', { class: 'small muted' }, 'Links'),
  seg([['none', 'None'], ['cross', 'Between projects'], ['all', 'All']], ctx.portfolioArrows, (choice) => {
    ctx.portfolioArrows = choice;
    ctx.render();
  }, 'Links'));

// The target picker (TASK-011, D-104): a box to type any task's or phase's name, whose list
// starts with the milestones by date. Emptying it, or its ×, stops showing a target.
// `entries` are { task, name }; `onPick` gets a task id, or null.
function targetPicker(entries, current, onPick, lead = 'to') {
  const options = targetOptions(entries);
  const now = options.find((o) => o.id === current) ?? null;
  const nameOf = (id) => entries.find((e) => e.task.id === id)?.task.name ?? '';
  const commit = (el) => {
    const value = el.value.trim();
    if (!value) {
      if (current) onPick(null);
      return;
    }
    if (now && el.value === now.label) return;
    const found = findTarget(options, value, nameOf);
    if (!found) {
      el.value = now?.label ?? '';
      toast(`No task or phase here is called "${value}".`, 'error');
      return;
    }
    onPick(found.id);
  };
  return h('span', { class: 'target-pick', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
    h('span', { class: 'small muted' }, lead),
    h('input', {
      type: 'text', list: 'target-options', value: now?.label ?? '', placeholder: 'Pick a milestone or type a name',
      'aria-label': 'Target', 'data-action': 'target', autocomplete: 'off', style: { width: '230px' },
      title: 'What drives this task or phase is shown: red, spare days, or faded',
      onchange: (e) => commit(e.target),
      // A pick from the list applies at once; typing waits for Enter or leaving the box.
      oninput: (e) => {
        if (e.inputType === 'insertReplacementText' || e.inputType === undefined) commit(e.target);
      },
    }),
    h('datalist', { id: 'target-options' }, options.map((o) => h('option', { value: o.label }, o.milestone ? fmtDate(o.date, true) : ''))),
    current ? h('button', {
      class: 'btn ghost icon', type: 'button', 'data-action': 'clear-target', 'aria-label': 'Stop showing what drives it', title: 'Stop showing what drives it',
      onclick: () => onPick(null),
    }, '×') : null);
}

// "Critical path: Off · Each project · Whole portfolio" on All projects (FEAT-014, D-085).
// Each project draws every project's own path; Whole portfolio, what drives a target you
// pick (TASK-011), with its picker beside it. Kept in this browser (D-110).
const pathChoice = () => {
  const value = ctx.portfolioPath;
  const option = (key, label, extra = {}) => h('button', {
    type: 'button',
    'aria-pressed': String(value === key),
    'data-path': key,
    onclick: () => {
      ctx.portfolioPath = key;
      ctx.render();
    },
    ...extra,
  }, label);
  return h('span', { class: 'path-choice', style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
    h('span', { class: 'small muted' }, 'Critical path'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Critical path' },
      option('off', 'Off'),
      option('each', 'Each project'),
      option('portfolio', 'Whole portfolio', { title: 'What drives a task or phase you pick, across projects' })),
    value === 'portfolio'
      ? targetPicker(ctx.portfolioProjects().flatMap((p) => p.tasks.map((task) => ({ task, name: `${p.name} › ${task.name}` }))), ctx.portfolioTarget, (id) => {
        ctx.portfolioTarget = id;
        ctx.render();
      })
      : null);
};

export function renderGanttView(view, project) {
  view.classList.add('fill');
  const mode = currentMode();
  const pal = PALETTES[mode];
  const options = ctx.gantt;
  const mobile = ctx.isMobile();
  const zoom = options.zoom ?? (mobile ? 'week' : 'fit');
  const colorFn = (name) => projectColor(name, mode);
  const hasBaseline = !!project?.baseline;
  const showBaseline = hasBaseline && options.baseline;
  const showConflicts = options.conflicts;
  // Holidays belong to each project, so only a project's own chart shows them.
  const projectHolidays = project?.calendar?.holidays ?? [];
  const holidays = options.holidays ? projectHolidays : [];
  const showLags = options.lags;
  const showWhere = !project && ctx.projectLabels;

  // Hidden tasks leave every chart, a project's own and All projects (FEAT-015).
  const rowsWith = (drives) => (fn, collapsed) => (project
    ? projectRows(project, ctx.data, fn, collapsed, ctx.hidden, ctx.linkedPlaces(project.id), drives)
    : portfolioRows(ctx.data, fn, {
      detail: options.detail, links: ctx.portfolioArrows, path: ctx.portfolioPath, keptPaths: ctx.keptPaths, collapsed, projects: ctx.portfolioProjects(),
      hidden: ctx.hidden, drives,
    }));
  // What drives a target (TASK-011): on All projects with Whole portfolio, across every
  // project; on a project's chart, through its own tasks and the linked rows on it (D-105).
  const targetId = project ? ctx.projectTarget(project.id) : ctx.portfolioPath === 'portfolio' ? ctx.portfolioTarget : null;
  let drives = null;
  let plain = null;
  if (project) {
    plain = rowsWith(null)(colorFn, ctx.collapsed);
    if (targetId) drives = drivesTo(targetId, new Set([...project.tasks.map((t) => t.id), ...plain.rows.filter((r) => r.external).map((r) => r.key)]));
  } else if (targetId) {
    drives = drivesTo(targetId);
  }
  const target = drives ? ctx.findTask(drives.target) : null;
  const drivesLabel = target ? `Drives ${target.task.name}` : null;
  const showCritical = drives ? true : project ? options.critical : ctx.portfolioPath === 'each';
  // On All projects, the phase paths kept on with a project's "paths" mark (D-086). On a
  // project's chart, a target's path takes the place of its phase paths, as of its red one.
  const showPhases = project ? options.phases && !drives : true;
  const build = rowsWith(drives);
  const { rows, links } = drives || !plain ? build(colorFn, ctx.collapsed) : plain;
  // The project's own picker, beside its Critical path box (D-098).
  const projectPicker = () => targetPicker([
    ...project.tasks.map((task) => ({ task, name: task.name })),
    ...(plain?.rows ?? []).filter((r) => r.external).map((r) => ({ task: ctx.findTask(r.key)?.task, name: r.label })).filter((e) => e.task),
  ], targetId, (id) => {
    ctx.setProjectTarget(project.id, id);
    ctx.render();
  }, 'What drives');
  const held = heldEdit();

  const toolbar = h('div', { class: 'toolbar' },
    seg([['fit', 'Fit'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter']], zoom, (z) => {
      options.zoom = z;
      ctx.render();
    }, 'Zoom'),
    windowFields(project),
    project ? checkbox('Critical path', options.critical, (v) => {
      options.critical = v;
      ctx.render();
    }) : null,
    // On a phone the toolbar has no room to spare, so the picker shows there once a target is
    // picked with the panel's "Show what drives this".
    project && (!mobile || targetId) ? projectPicker() : null,
    // Each phase's own critical path (FEAT-006), on by default (D-039).
    project ? checkbox('Phase paths', options.phases, (v) => {
      options.phases = v;
      ctx.render();
    }) : seg([['key', 'Key items'], ['all', 'All tasks']], options.detail, (d) => {
      options.detail = d;
      ctx.render();
    }, 'Detail'),
    project ? null : linksChoice(),
    project ? null : pathChoice(),
    checkbox('Conflicts', options.conflicts, (v) => {
      options.conflicts = v;
      ctx.render();
    }),
    projectLabelsBox(project),
    checkbox('Lead/lag', options.lags, (v) => {
      options.lags = v;
      ctx.render();
    }),
    projectHolidays.length ? checkbox('Holidays', options.holidays, (v) => {
      options.holidays = v;
      ctx.render();
    }) : null,
    hasBaseline ? checkbox('Baseline', options.baseline, (v) => {
      options.baseline = v;
      ctx.render();
    }) : null,
    hiddenControl(project),
    h('span', { class: 'spacer' }),
    project ? h('button', {
      class: 'btn',
      title: hasBaseline ? 'Replace the saved baseline with the current schedule' : 'Save the current schedule to compare against later',
      onclick: async () => {
        const done = await api('POST', `/api/projects/${project.id}/baseline`);
        if (done) {
          options.baseline = true;
          ctx.render();
        }
      },
    }, hasBaseline ? 'Update baseline' : 'Set baseline') : null,
    h('button', {
      class: 'btn primary',
      'data-action': 'export',
      disabled: !rows.length,
      onclick: () => openExportDialog({
        kind: 'gantt',
        title: project ? project.name : 'Portfolio plan',
        subtitle: subtitleFor(project),
        today: ctx.data.today,
        showCritical,
        drivesLabel,
        showPhases,
        showBaseline,
        showConflicts,
        holidays,
        showLags,
        showWhere,
        multi: !project,
        note: exportNote(project),
        window: windowOf(project),
        build: (fn) => build(fn, ctx.collapsed),
      }),
    }, icon('image'), 'Copy for PowerPoint'));

  if (!rows.length) {
    view.append(toolbar, h('div', { class: 'empty' }, h('h2', {}, 'Nothing to chart yet'), h('p', {}, 'Add tasks to see them on the Gantt chart.')));
    return;
  }

  const scroller = h('div', { class: 'chart-scroll', 'data-scroll-key': `gantt:${project?.id ?? 'all'}:${zoom}` });
  const legendColor = project ? colorFn(project.color) : colorFn('blue');
  const drivesKey = drives ? { label: drivesLabel, spare: rows.some((r) => r.spare), faded: rows.some((r) => r.faded) } : null;
  view.append(toolbar, ganttLegend(pal, legendColor, showCritical, showBaseline, links.some((l) => l.cross), showConflicts && rows.some((r) => r.conflict), holidays.length > 0, showPhases ? phasesIn(rows) : [], drivesKey), scroller);

  const layout = layoutGantt({
    rows,
    links,
    pal,
    text: makeText(SCREEN_FONT),
    width: scroller.clientWidth || 800,
    zoom,
    labelWidth: mobile ? 160 : 340,
    showPoc: !mobile,
    showWbs: !mobile,
    showCritical,
    drivesLabel,
    showPhases,
    showBaseline,
    showConflicts,
    holidays,
    showLags,
    showWhere,
    today: ctx.data.today,
    pointPaths: !project, // on screen only: exports draw the kept phase paths alone (D-111)
    selectedTask: ctx.taskId, // on screen only: exports draw their own charts
    range: heldRange(held),
    window: windowOf(project),
  });
  mountGantt(scroller, layout, pal, rows, held, project);
  scroller.addEventListener('firstshow', () => {
    if (zoom === 'fit') return;
    const { startN, ppd } = layout.geometry;
    scroller.scrollLeft = Math.max(0, (toN(ctx.data.today) - startN) * ppd - 60);
  });
}

// Room on the chart for everywhere a waiting change would put its tasks.
function heldRange(held) {
  if (!held) return undefined;
  const moves = [held.preview.self, ...held.preview.moved];
  return { start: moves.map((m) => m.start).sort()[0], end: moves.map((m) => m.end).sort().at(-1) };
}

// Dashed outlines of where tasks would go. These sit on top of the chart's drawing rather
// than in it, so they can never reach an export.
function drawGhosts(body, moves, g, rows, pal) {
  const NS = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(NS, 'g');
  layer.setAttribute('pointer-events', 'none');
  for (const move of moves) {
    const index = rows.findIndex((r) => r.key === move.id);
    if (index < 0) continue;
    const cy = g.rowsTop + index * g.rowH + g.rowH / 2;
    const left = g.labelWidth + (toN(move.start) - g.startN) * g.ppd;
    const width = Math.max(3, (toN(move.end) - toN(move.start) + 1) * g.ppd);
    let shape;
    // A milestone lasting several days (FEAT-010) has a ghost bar, like a task.
    if (move.milestone && move.start === move.end) {
      const cx = left + g.ppd / 2;
      shape = document.createElementNS(NS, 'polygon');
      shape.setAttribute('points', `${cx},${cy - 8} ${cx + 8},${cy} ${cx},${cy + 8} ${cx - 8},${cy}`);
    } else {
      shape = document.createElementNS(NS, 'rect');
      shape.setAttribute('x', left);
      shape.setAttribute('y', cy - 8);
      shape.setAttribute('width', width);
      shape.setAttribute('height', 16);
      shape.setAttribute('rx', 4);
    }
    shape.setAttribute('fill', pal.selected);
    shape.setAttribute('fill-opacity', 0.14);
    shape.setAttribute('stroke', pal.selected);
    shape.setAttribute('stroke-width', 1.5);
    shape.setAttribute('stroke-dasharray', '4 3');
    shape.setAttribute('data-ghost', move.id);
    layer.append(shape);
  }
  body.append(layer);
  return layer;
}

function mountGantt(scroller, layout, pal, rows, held, project) {
  const { regions, geometry: g, width, height } = layout;
  const chartW = width - g.labelWidth;
  const bodyH = g.rowsBottom - g.rowsTop;
  const pane = (prims, viewBox, cls) => {
    const svg = renderSvg(prims, { width, height, view: viewBox, background: pal.surface, label: cls === 'pane-body' ? 'Gantt chart' : undefined });
    svg.setAttribute('class', cls);
    return svg;
  };
  const corner = pane(regions.corner, { x: 0, y: g.top, w: g.labelWidth, h: g.head }, 'pane-corner');
  const head = pane(regions.head, { x: g.labelWidth, y: g.top, w: chartW, h: g.head }, 'pane-head');
  const labels = pane(regions.labels, { x: 0, y: g.rowsTop, w: g.labelWidth, h: bodyH }, 'pane-labels');
  const body = pane(regions.body, { x: g.labelWidth, y: g.rowsTop, w: chartW, h: bodyH }, 'pane-body');
  const grid = h('div', { class: 'gantt-grid', style: { gridTemplateColumns: `${g.labelWidth}px ${chartW}px` } }, corner, head, labels, body);
  scroller.append(grid);
  const heldGhosts = held ? drawGhosts(body, [held.preview.self, ...held.preview.moved], g, rows, pal) : null;
  // A dot past the bar pointed at, to drag a link from (FEAT-013).
  mountQuickLink({ body, g, bars: layout.bars, rows, pal, project });

  let dragged = false;
  grid.addEventListener('click', (event) => {
    if (dragged) {
      dragged = false;
      return;
    }
    const key = event.target.closest?.('[data-task]')?.getAttribute('data-task');
    if (!key) return;
    // Shift-click on a task: show what drives it (D-095), as the panel's button does.
    if (event.shiftKey && !key.includes(':') && ctx.findTask(key)) {
      hideTip();
      ctx.showDrivers(key);
      return;
    }
    if (key.startsWith('paths:')) {
      const id = key.slice(6);
      if (ctx.keptPaths.has(id)) ctx.keptPaths.delete(id);
      else ctx.keptPaths.add(id);
      hideTip();
      ctx.render();
    } else if (key.startsWith('hide:')) {
      ctx.hidden.add(key.slice(5));
      hideTip();
      ctx.render();
    } else if (key.startsWith('hideproject:') || key.startsWith('showproject:')) {
      hideTip();
      setProjectHidden(key.slice(key.indexOf(':') + 1), key.startsWith('hide'));
    } else if (key.startsWith('phases:')) {
      hideTip();
      openPhaseMenu(key.slice(7), event.target.closest('[data-task]'));
    } else if (key.startsWith('unplace:')) {
      const id = key.slice(8);
      ctx.setLinkedPlaces(project.id, ctx.linkedPlaces(project.id).filter((p) => p.id !== id));
      hideTip();
      ctx.render();
    } else if (key.startsWith('toggle:')) {
      const raw = key.slice(7);
      const id = raw.startsWith('project:') ? raw.slice(8) : raw;
      if (ctx.collapsed.has(id)) ctx.collapsed.delete(id);
      else ctx.collapsed.add(id);
      ctx.render();
    } else if (key.startsWith('project:')) {
      ctx.go(`#/p/${key.slice(8)}/gantt`);
    } else {
      ctx.openTask(key);
    }
  });

  // On All projects, pointing at a project's name row shows its phase paths (D-086).
  if (!project) {
    let on = null;
    const point = (id) => {
      if (id === on) return;
      on = id;
      for (const node of body.querySelectorAll('[data-paths]')) node.toggleAttribute('data-on', node.getAttribute('data-paths') === id);
    };
    labels.addEventListener('pointermove', (event) => {
      const box = labels.getBoundingClientRect();
      const row = rows[Math.floor((event.clientY - box.top) * (bodyH / box.height) / g.rowH)];
      point(row?.kind === 'project' ? row.key.slice('project:'.length) : null);
    });
    labels.addEventListener('pointerleave', () => point(null));
  }

  // Drag a name up or down, on a project's own chart. Its own tasks move in the outline,
  // which is saved. Another project's task (FEAT-012) only moves on this chart, kept in
  // this browser as "right below task X", so it follows X wherever X goes (D-092).
  if (project) {
    const NS = 'http://www.w3.org/2000/svg';
    const order = rows.filter((r) => !r.external).map((r) => ({ id: r.key, depth: r.depth, open: !!r.collapsible && !r.collapsed }));
    const ownAt = new Map(order.map((r, i) => [r.id, i]));
    const shownAt = rows.flatMap((r, i) => (r.external ? [] : [i])); // own row -> chart row
    let lines = [];
    // A line across both panes at a gap between the chart's rows.
    const drawLine = (edge, depth) => {
      for (const line of lines) line.remove();
      lines = [];
      if (edge === null) return;
      const y = g.rowsTop + edge * g.rowH;
      const from = 10 + depth * 14;
      for (const [svg, x1, x2] of [[labels, from, g.labelWidth], [body, g.labelWidth, width]]) {
        const line = document.createElementNS(NS, 'line');
        Object.entries({ x1, x2, y1: y, y2: y, stroke: pal.selected, 'stroke-width': 2, 'pointer-events': 'none', 'data-drop-line': 'true' })
          .forEach(([k, v]) => line.setAttribute(k, v));
        svg.append(line);
        lines.push(line);
      }
      const dot = document.createElementNS(NS, 'circle');
      Object.entries({ cx: from, cy: y, r: 3.5, fill: pal.selected, 'pointer-events': 'none' }).forEach(([k, v]) => dot.setAttribute(k, v));
      labels.append(dot);
      lines.push(dot);
    };
    const chartRowAt = (clientY) => {
      const box = labels.getBoundingClientRect();
      const y = (clientY - box.top) * (bodyH / box.height);
      const index = Math.floor(y / g.rowH);
      if (index < 0 || index >= rows.length) return null;
      return { index, lower: y - index * g.rowH >= g.rowH / 2 };
    };
    // For moving one of the project's own tasks, a linked row counts as part of the task
    // it goes with: the top half of the one after it, or the bottom half of the one before.
    const ownRowAt = (clientY) => {
      const hit = chartRowAt(clientY);
      if (!hit) return null;
      const row = rows[hit.index];
      if (!row.external) return { index: ownAt.get(row.key), lower: hit.lower };
      const next = rows.slice(hit.index + 1).find((r) => !r.external);
      const prev = rows.slice(0, hit.index).reverse().find((r) => !r.external);
      if ((row.side !== 'below' || !prev) && next) return { index: ownAt.get(next.key), lower: false };
      return prev ? { index: ownAt.get(prev.key), lower: true } : null;
    };
    // A gap in the outline, drawn below the linked rows that stay with the task above it.
    const ownLine = (place) => {
      if (!place) return drawLine(null);
      let edge = place.edge > 0 ? shownAt[place.edge - 1] + 1 : 0;
      while (edge < rows.length && rows[edge].external && rows[edge].side !== 'above') edge++;
      drawLine(edge, place.depth);
    };
    // Letting go of a linked row keeps it right below the nearest task of this project
    // above the line, after any rows already kept there that are above the line too.
    const dropLinked = (dragAt) => (place) => {
      const rest = rows.filter((_, i) => i !== dragAt);
      const edge = place.edge > dragAt ? place.edge - 1 : place.edge;
      let at = edge - 1;
      while (at >= 0 && rest[at].external) at--;
      const after = at >= 0 ? rest[at].key : '';
      const keptAbove = rest.slice(at + 1, edge).filter((r) => r.moved).map((r) => r.key);
      const id = rows[dragAt].key;
      const places = ctx.linkedPlaces(project.id).filter((p) => p.id !== id);
      const prior = keptAbove.length ? places.findIndex((p) => p.id === keptAbove.at(-1)) : -1;
      places.splice(prior + 1, 0, { id, after });
      ctx.setLinkedPlaces(project.id, places);
      ctx.render();
    };
    labels.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      const control = event.target.closest?.('[data-task]')?.getAttribute('data-task') ?? '';
      if (control.startsWith('toggle:') || control.startsWith('hide:') || control.startsWith('unplace:')) return;
      const hit = chartRowAt(event.clientY);
      if (!hit) return;
      event.preventDefault();
      const row = rows[hit.index];
      if (!row.external) {
        dragToReorder(event, { dragId: row.key, rows: order, rowAt: ownRowAt, showLine: ownLine, scroller });
        return;
      }
      dragToReorder(event, {
        dragId: row.key,
        rows,
        rowAt: chartRowAt,
        scroller,
        showLine: (place) => drawLine(place ? place.edge : null, 0),
        placeAt: ({ index, lower }) => {
          const edge = lower ? index + 1 : index;
          return edge === hit.index || edge === hit.index + 1 ? null : { edge };
        },
        drop: dropLinked(hit.index),
      });
    });
  }

  // Drag a bar to move it, or its right edge to change the finish. Mouse only:
  // on touch screens a swipe has to scroll the chart.
  const EDGE = 8;
  // A bar narrower than three edges has no resize edge, so the whole of it moves it
  // (BUG-015): short tasks when zoomed out would otherwise be resize-only.
  const onResizeEdge = (info, x) => !info.milestone && info.right - info.left >= 3 * EDGE && info.right - x <= EDGE;
  const pointX = (event) => event.clientX - body.getBoundingClientRect().left + g.labelWidth;
  const barInfo = (target) => {
    const found = ctx.findTask(target.getAttribute('data-task'));
    if (!found) return null;
    const { computed: c } = found.task;
    const left = g.labelWidth + (toN(c.start) - g.startN) * g.ppd;
    const right = g.labelWidth + (toN(c.end) + 1 - g.startN) * g.ppd;
    return { task: found.task, left, right, milestone: !!found.task.milestone };
  };

  body.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const target = event.target.closest?.('[data-drag=true]');
    if (!target) return;
    const info = barInfo(target);
    if (info) target.style.cursor = onResizeEdge(info, pointX(event)) ? 'ew-resize' : 'grab';
  });

  body.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const target = event.target.closest?.('[data-drag=true]');
    if (!target) return;
    const info = barInfo(target);
    if (!info) return;
    event.preventDefault();
    const startX = pointX(event);
    // A milestone only moves: it has no finish of its own to drag.
    const resize = onResizeEdge(info, startX);
    const barBox = target.getBBox();
    const c = info.task.computed;
    // A milestone lasting several days (FEAT-010) moves as a whole, with a bar-shaped ghost.
    const point = info.milestone && c.start === c.end;
    const ghost = document.createElementNS('http://www.w3.org/2000/svg', point ? 'polygon' : 'rect');
    if (point) {
      const cx = barBox.x + barBox.width / 2;
      const cy = barBox.y + barBox.height / 2;
      const r = barBox.width / 2 + 2;
      ghost.setAttribute('points', `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`);
    } else {
      // A ranged milestone's line is thin, so its ghost takes a bar's height around it.
      const tall = info.milestone ? 16 : barBox.height;
      ghost.setAttribute('y', barBox.y + barBox.height / 2 - tall / 2);
      ghost.setAttribute('height', tall);
      ghost.setAttribute('rx', 4);
    }
    ghost.setAttribute('fill', 'none');
    ghost.setAttribute('stroke', pal.ink);
    ghost.setAttribute('stroke-width', 1.5);
    ghost.setAttribute('stroke-dasharray', '4 3');
    ghost.setAttribute('pointer-events', 'none');
    let delta = 0;
    let moved = false;
    // Moving a task tracked by dates moves both of them.
    const fieldsFor = (days) => {
      if (resize) return { end: fromN(toN(c.end) + days) };
      const fields = { start: fromN(toN(c.start) + days) };
      if (info.task.trackBy === 'dates' && !info.milestone) fields.end = fromN(toN(c.end) + days);
      return fields;
    };
    let previewedDelta = 0;
    let knockOn = '';
    let liveGhosts = null;
    const showKnockOn = () => {
      if (delta === previewedDelta) return;
      previewedDelta = delta;
      liveGhosts?.remove();
      liveGhosts = null;
      const preview = delta ? previewEdit(info.task.id, fieldsFor(delta)) : null;
      const others = preview?.moved ?? [];
      const conflicts = (preview?.conflicts ?? []).filter((x) => x.id !== info.task.id).length;
      if (others.length) liveGhosts = drawGhosts(body, others, g, rows, pal);
      const lines = [];
      if (others.length) lines.push(`Moves ${plural(others.length, 'other task')}`);
      if (conflicts) lines.push(`Causes ${plural(conflicts, 'conflict')}`);
      knockOn = lines.length ? `\n${lines.join('\n')}` : '';
    };

    const update = (moveEvent) => {
      const dx = pointX(moveEvent) - startX;
      if (!moved && Math.abs(dx) < 4) return;
      if (!moved) {
        moved = true;
        body.append(ghost);
        document.body.style.cursor = resize ? 'ew-resize' : 'grabbing';
      }
      delta = Math.round(dx / g.ppd);
      if (resize) {
        const minDelta = toN(c.start) - toN(c.end);
        delta = Math.max(delta, minDelta);
      }
      showKnockOn();
      heldGhosts?.remove();
      const shift = delta * g.ppd;
      if (point) {
        ghost.setAttribute('transform', `translate(${shift} 0)`);
      } else {
        ghost.setAttribute('x', resize ? info.left : info.left + shift);
        ghost.setAttribute('width', resize ? info.right + shift - info.left : info.right - info.left);
      }
      const label = resize
        ? `Finish: ${fmtDate(fromN(toN(c.end) + delta), true)}`
        : `${info.milestone ? 'Date' : 'Start'}: ${fmtDate(fromN(toN(c.start) + delta), true)}`;
      showTip(`${label}${knockOn}`, moveEvent.clientX, moveEvent.clientY);
    };
    const finish = async () => {
      removeEventListener('pointermove', update);
      removeEventListener('pointerup', finish);
      removeEventListener('pointercancel', cancel);
      removeEventListener('keydown', escape, true);
      document.body.style.cursor = '';
      ghost.remove();
      liveGhosts?.remove();
      hideTip();
      // Puts back the outlines of a change still waiting, which the drag took off.
      if ((!moved || !delta) && heldGhosts && !heldGhosts.isConnected) body.append(heldGhosts);
      if (!moved) return;
      dragged = true;
      setTimeout(() => {
        dragged = false;
      }, 0);
      if (!delta) return;
      const fields = fieldsFor(delta);
      if (proposeEdit(info.task.id, fields)) ctx.openTask(info.task.id);
      else await api('PATCH', `/api/tasks/${info.task.id}`, fields);
    };
    const cancel = () => {
      moved = false;
      finish();
    };
    // Esc abandons the drag. The release that follows mustn't count as a click on the bar.
    const escape = (keyEvent) => {
      if (keyEvent.key !== 'Escape') return;
      keyEvent.stopPropagation();
      if (moved) {
        dragged = true;
        addEventListener('pointerup', () => setTimeout(() => {
          dragged = false;
        }, 0), { once: true });
      }
      cancel();
    };
    addEventListener('pointermove', update);
    addEventListener('pointerup', finish);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', escape, true);
  });
}

// The eye on a project's row on All projects (FEAT-017) sets the same saved "Hide from All
// projects" as the project's settings (D-135), so the project leaves every All projects tab.
async function setProjectHidden(id, hide) {
  const project = ctx.data.projects.find((p) => p.id === id);
  if (!project) return;
  if (!await api('PATCH', `/api/projects/${id}`, { hidden: hide })) return;
  toast(hide
    ? `${project.name} is hidden from All projects. Bring it back with "Show hidden projects" or its settings.`
    : `${project.name} is back on All projects.`);
}

// The "phases ▾" list on a project's row on All projects (D-136): a box per phase, ticked
// while it shows. It uses the one hidden list every chart shares (D-087), and stays open
// while you tick, until you click elsewhere, press Esc or leave the page.
function openPhaseMenu(projectId, anchor) {
  document.querySelector('.phase-menu')?.close();
  const project = ctx.data.projects.find((p) => p.id === projectId);
  if (!project) return;
  const phases = project.tasks.filter((t) => !t.parentId && t.computed.isSummary);
  const menu = h('div', { class: 'phase-menu', role: 'dialog', 'aria-label': `Phases of ${project.name}` },
    h('div', { class: 'phase-menu-head' }, `Phases of ${project.name}`),
    ...phases.map((phase) => h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: !ctx.hidden.has(phase.id), 'data-phase': phase.id,
        onchange: (event) => {
          if (event.target.checked) ctx.hidden.delete(phase.id);
          else ctx.hidden.add(phase.id);
          ctx.render();
        },
      }),
      h('span', {}, phase.name))));
  const close = () => {
    menu.remove();
    removeEventListener('pointerdown', outside, true);
    removeEventListener('keydown', escape, true);
    removeEventListener('hashchange', close);
  };
  const outside = (event) => {
    if (!menu.contains(event.target)) close();
  };
  const escape = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
  };
  menu.close = close;
  document.body.append(menu);
  const box = anchor?.getBoundingClientRect() ?? { left: 20, bottom: 80 };
  const width = menu.offsetWidth;
  menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - width - 8))}px`;
  menu.style.top = `${Math.min(box.bottom + 4, innerHeight - menu.offsetHeight - 8)}px`;
  menu.querySelector('input')?.focus();
  addEventListener('pointerdown', outside, true);
  addEventListener('keydown', escape, true);
  addEventListener('hashchange', close);
}

// "Project labels": a milestone's project and phase on All projects (FEAT-009, D-050). One
// setting for the Timeline and the Gantt, on by default, until the page reloads.
const projectLabelsBox = (project) => (project ? null : checkbox('Project labels', ctx.projectLabels, (v) => {
  ctx.projectLabels = v;
  ctx.render();
}));

// ---- Timeline ---------------------------------------------------------------

export function renderTimelineView(view, project) {
  const mode = currentMode();
  const pal = PALETTES[mode];
  const colorFn = (name) => projectColor(name, mode);
  const scope = ctx.timelineScope;
  const build = (fn) => (project ? projectGroups(project, scope, fn, ctx.data, ctx.hidden) : portfolioGroups(ctx.data, scope, fn, ctx.portfolioProjects(), ctx.hidden));
  const groups = build(colorFn);
  const hasItems = groups.some((g) => g.items.length);
  const showConflicts = ctx.timelineConflicts;
  const showWhere = !project && ctx.projectLabels;
  const anyConflict = showConflicts && groups.some((g) => g.items.some((i) => i.conflict));

  const toolbar = h('div', { class: 'toolbar', style: { marginBottom: '10px' } },
    seg([['key', 'Key items'], ['all', 'All tasks']], scope, (s) => {
      ctx.timelineScope = s;
      ctx.render();
    }, 'Timeline scope'),
    checkbox('Conflicts', showConflicts, (v) => {
      ctx.timelineConflicts = v;
      ctx.render();
    }),
    projectLabelsBox(project),
    windowFields(project),
    hiddenControl(project),
    h('span', { class: 'small muted', style: { flexBasis: ctx.isMobile() ? '100%' : 'auto' } }, 'Key items are milestones, top-level phases and tasks marked "Show on timeline".'),
    h('span', { class: 'spacer' }),
    h('button', {
      class: 'btn primary',
      'data-action': 'export',
      disabled: !hasItems,
      onclick: () => openExportDialog({
        kind: 'timeline',
        title: project ? `${project.name} timeline` : 'Portfolio timeline',
        subtitle: subtitleFor(project),
        today: ctx.data.today,
        multi: !project,
        showConflicts,
        showWhere,
        note: exportNote(project),
        window: windowOf(project),
        build,
      }),
    }, icon('image'), 'Copy for PowerPoint'));

  if (!hasItems) {
    view.append(toolbar, h('div', { class: 'empty' }, h('h2', {}, 'Nothing to show yet'), h('p', {}, 'Add tasks or milestones to build the timeline.')));
    return;
  }

  const card = h('div', { class: 'card chart-card', 'data-scroll-key': `timeline:${project?.id ?? 'all'}`, style: { overflowX: 'auto' } });
  view.append(toolbar, ...(anyConflict ? [h('div', { class: 'legend' }, conflictKey(pal))] : []), card);
  const width = Math.max(card.clientWidth - 10, 760);
  const layout = layoutTimeline({
    groups, pal, text: makeText(SCREEN_FONT), width, today: ctx.data.today, legend: !project, selectedTask: ctx.taskId, showConflicts,
    window: windowOf(project), showWhere,
  });
  const svg = renderSvg(layout.primitives, { width: layout.width, height: layout.height, background: pal.surface, label: 'Timeline' });
  svg.style.maxWidth = 'none';
  card.append(svg);
  card.addEventListener('click', (event) => {
    const id = event.target.closest?.('[data-task]')?.getAttribute('data-task');
    if (id) ctx.openTask(id);
  });
}
