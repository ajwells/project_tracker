// Drag to link on the Gantt (FEAT-013). Pointing at a bar, a milestone or a phase shows a
// small dot just past its right end (D-067, D-093). Dragging from the dot draws a line to
// the mouse, and lights up only the tasks that can take the link (D-082). Letting go on one
// makes it wait on the first, finish to start with no lag (D-108), saved as the panel saves
// links. If that would move tasks, it waits for Apply in the panel like a dragged bar
// (D-068). Then a short note says what was linked, with Edit to open its links (D-083).
// Mouse only, like dragging bars (D-107). Everything drawn here sits on top of the chart's
// drawing, so none of it reaches an export.

import { ctx } from './ctx.js';
import { h, hideTip, showTip } from './util.js';
import { linkTargets } from '../shared/link-check.js';
import { addLink } from './link-edits.js';
import { proposeLink } from './held-edit.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

// How far past a bar's right end the dot sits, and how far past that it stays while the
// mouse goes to it.
const DOT_GAP = 9;
const DOT_R = 4.5;
const REACH = DOT_GAP + 8;

// `body` is the chart's pane, `bars` where each row's bar is (layoutGantt), and `project`
// the project whose chart it is, or null on All projects.
export function mountQuickLink({ body, g, bars, rows, pal, project }) {
  const chartW = g.totalW - g.labelWidth;
  const bodyH = g.rowsBottom - g.rowsTop;
  // The point in the chart's own units under the mouse.
  const at = (event) => {
    const box = body.getBoundingClientRect();
    return {
      x: g.labelWidth + (event.clientX - box.left) * (chartW / box.width),
      y: g.rowsTop + (event.clientY - box.top) * (bodyH / box.height),
      inside: event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom,
    };
  };
  // A row that stands for a task, with its bar on the chart (not a project's rollup).
  const rowAt = (y) => {
    const index = Math.floor((y - g.rowsTop) / g.rowH);
    const row = rows[index];
    const bar = row && bars.get(row.key);
    if (!bar || !row.task || row.task.startsWith('project:')) return null;
    return { row, bar };
  };

  let dot = null;
  const hideDot = () => {
    dot?.remove();
    dot = null;
  };
  const showDot = ({ row, bar }) => {
    if (dot?.getAttribute('data-link-dot') === row.task) return;
    hideDot();
    const cx = bar.right + DOT_GAP;
    dot = svgEl('g', { 'data-link-dot': row.task, 'data-tip': 'Drag onto the task that follows to link them', style: 'cursor: crosshair' });
    dot.append(
      svgEl('circle', { cx, cy: bar.cy, r: DOT_R + 4, fill: 'transparent' }),
      svgEl('circle', { cx, cy: bar.cy, r: DOT_R, fill: pal.surface, stroke: pal.selected, 'stroke-width': 2 }),
    );
    body.append(dot);
  };

  // Only on the bar pointed at: from its left end to just past the dot.
  body.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const p = at(event);
    const hit = rowAt(p.y);
    if (hit && p.x >= hit.bar.left - 2 && p.x <= hit.bar.right + REACH) showDot(hit);
    else hideDot();
  });
  body.addEventListener('pointerleave', (event) => {
    if (!event.buttons) hideDot();
  });

  body.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest?.('[data-link-dot]');
    if (!handle || event.pointerType !== 'mouse' || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const fromId = handle.getAttribute('data-link-dot');
    const fromRow = rows.find((r) => r.task === fromId);
    const fromBar = fromRow && bars.get(fromRow.key);
    if (!fromBar) return;
    dragLink(event, { fromId, fromBar, body, rows, bars, pal, at, rowAt, project, hideDot });
  });
}

function dragLink(downEvent, { fromId, fromBar, body, rows, bars, pal, at, rowAt, project, hideDot }) {
  const startX = downEvent.clientX;
  const startY = downEvent.clientY;
  const targets = linkTargets(ctx.data.projects, fromId);
  const x1 = fromBar.right + DOT_GAP;
  const y1 = fromBar.cy;
  const layer = svgEl('g', { 'pointer-events': 'none', 'data-link-drag': fromId });
  const ring = (bar, attrs) => svgEl('rect', {
    x: bar.left - 4, y: bar.cy - 12, width: bar.right - bar.left + 8, height: 24, rx: 6,
    fill: pal.selected, stroke: pal.selected, ...attrs,
  });
  const lit = new Map();
  for (const row of rows) {
    const bar = bars.get(row.key);
    if (!bar || !targets.has(row.task)) continue;
    const mark = ring(bar, { 'fill-opacity': 0.06, 'stroke-opacity': 0.55, 'stroke-width': 1, 'stroke-dasharray': '3 3', 'data-link-target': row.task });
    lit.set(row.task, { mark, bar });
    layer.append(mark);
  }
  const line = svgEl('line', { x1, y1, x2: x1, y2: y1, stroke: pal.selected, 'stroke-width': 1.6, 'stroke-dasharray': '5 3' });
  const tip = svgEl('circle', { cx: x1, cy: y1, r: 3.5, fill: pal.selected });
  const over = ring({ left: 0, right: 0, cy: 0 }, { 'fill-opacity': 0.12, 'stroke-width': 2, 'data-link-over': '' });
  over.style.display = 'none';
  layer.append(over, line, tip, svgEl('circle', { cx: x1, cy: y1, r: DOT_R, fill: pal.selected }));

  let moved = false;
  let target = null;
  const name = (id) => ctx.findTask(id)?.task.name ?? '';
  const move = (event) => {
    if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) < 4) return;
    if (!moved) {
      moved = true;
      hideDot();
      body.append(layer);
      document.body.style.cursor = 'crosshair';
    }
    const p = at(event);
    line.setAttribute('x2', p.x);
    line.setAttribute('y2', p.y);
    tip.setAttribute('cx', p.x);
    tip.setAttribute('cy', p.y);
    const hit = p.inside ? rowAt(p.y) : null;
    target = hit && lit.has(hit.row.task) ? hit.row.task : null;
    if (target) {
      const { bar } = lit.get(target);
      Object.entries({ x: bar.left - 4, y: bar.cy - 12, width: bar.right - bar.left + 8 }).forEach(([k, v]) => over.setAttribute(k, v));
      over.setAttribute('data-link-over', target);
      over.style.display = '';
      showTip(`Link: ${name(target)} after ${name(fromId)} (FS 0)`, event.clientX, event.clientY);
    } else {
      over.style.display = 'none';
      over.setAttribute('data-link-over', '');
      showTip(lit.size ? 'Drop on a lit-up task to link it' : 'No task can take a link from here', event.clientX, event.clientY);
    }
  };
  const end = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', end);
    removeEventListener('keydown', escape, true);
    document.body.style.cursor = '';
    layer.remove();
    hideTip();
  };
  // The release's own click mustn't open a task. Ended by the next click or press, with no
  // timer, which a busy page can run late (as in reorder.js).
  const swallowClick = () => {
    const stop = (event) => {
      event.stopPropagation();
      event.preventDefault();
      done();
    };
    const done = () => {
      removeEventListener('click', stop, true);
      removeEventListener('pointerdown', done, true);
    };
    addEventListener('click', stop, true);
    addEventListener('pointerdown', done, true);
  };
  const up = () => {
    end();
    if (!moved) return;
    swallowClick();
    if (target) makeLink(fromId, target, project?.id ?? null);
  };
  // Esc abandons the drag, and the panel stays as it was.
  const escape = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (moved) swallowClick();
    end();
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', end);
  addEventListener('keydown', escape, true);
}

// Makes `taskId` wait on `predId`. If that moves tasks, it waits in the panel for Apply.
export async function makeLink(predId, taskId, chart = null) {
  if (proposeLink(taskId, predId, chart)) {
    ctx.openTask(taskId);
    return;
  }
  if (await addLink(taskId, predId)) linkedNote(predId, taskId, chart);
}

// "Linked: Review after Drawings (FS 0) · Edit". A task in another project than the chart's
// is named with its project; on All projects, both are when they differ (D-094).
export function linkedNote(predId, taskId, chart = null) {
  const pred = ctx.findTask(predId);
  const succ = ctx.findTask(taskId);
  if (!pred || !succ) return;
  const apart = pred.project.id !== succ.project.id;
  const where = (found) => ((chart ? found.project.id !== chart : apart) ? ` in ${found.project.name}` : '');
  document.querySelector('[data-link-note]')?.remove();
  const note = h('div', { class: 'toast link-note', 'data-link-note': taskId, role: 'status' },
    `Linked: ${succ.task.name}${where(succ)} after ${pred.task.name}${where(pred)} (FS 0) · `,
    h('button', {
      type: 'button',
      class: 'link-note-edit',
      'data-action': 'edit-link',
      onclick: () => {
        note.remove();
        ctx.openTask(taskId);
        document.querySelector('.drawer [data-section=links]')?.scrollIntoView({ block: 'start' });
      },
    }, 'Edit'));
  document.getElementById('toasts').append(note);
  setTimeout(() => note.remove(), 8000);
}
