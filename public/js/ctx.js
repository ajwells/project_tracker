// Shared app state and server access, used by every view.

import { downloadBlob, saving, toast } from './util.js';
import { LocalStore, STORAGE_KEY } from './local-store.js';
import { applyChange } from '../shared/routes.js';
import { isFirmLead } from '../shared/scheduler.js';
import { HttpError } from '../shared/store-core.js';

// Set by the single-file build (npm run build:static), which runs with no server at all,
// keeping projects in this browser as when the server isn't saving data.
export const STATIC = globalThis.PROJECT_TRACKER_STATIC === true;

const storage = {
  get(key, fallback = null) {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Private browsing can block storage; preferences just won't persist.
    }
  },
};

const LINK_CHOICES = ['none', 'cross', 'all'];
// Whole portfolio ('portfolio') is what drives a target you pick (TASK-011).
const PATH_CHOICES = ['off', 'each', 'portfolio'];

const LINKED_PLACES = 'tracker.linkedRows';
const PROJECT_TARGETS = 'tracker.projectTargets';
// An object kept in this browser under `key`, or {} when it's missing or unreadable.
const readObject = (key) => {
  try {
    const all = JSON.parse(storage.get(key, '{}'));
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
};
const readPlaces = () => readObject(LINKED_PLACES);

// A set kept in this browser under `key`, saved on every change.
class StoredSet extends Set {
  constructor(key) {
    super();
    this.key = key;
    try {
      for (const value of JSON.parse(storage.get(key, '[]'))) super.add(value);
    } catch {
      // An unreadable copy starts empty.
    }
  }
  add(value) {
    if (!this.has(value)) {
      super.add(value);
      this.save();
    }
    return this;
  }
  delete(value) {
    const had = super.delete(value);
    if (had) this.save();
    return had;
  }
  clear() {
    super.clear();
    this.save();
  }
  // Drops what isn't in `known` any more, such as a deleted task.
  keepOnly(known) {
    let dropped = false;
    for (const value of this) if (!known.has(value)) dropped = super.delete(value) || dropped;
    if (dropped) this.save();
  }
  save() {
    storage.set(this.key, this.size ? JSON.stringify([...this]) : null);
  }
}

let data = null;

export const ctx = {
  // Every new copy of the data drops hides of tasks it no longer has.
  get data() {
    return data;
  },
  set data(value) {
    data = value;
    if (value?.projects) ctx.hidden.keepOnly(new Set(value.projects.flatMap((p) => p.tasks.map((t) => t.id))));
  },
  route: { projectId: null, tab: 'overview' },
  taskId: null,
  collapsed: new Set(),
  hidden: new StoredSet('tracker.hidden'), // tasks hidden from every chart, by task id, kept in this browser (FEAT-015)
  showHiddenProjects: false, // "Show N hidden projects" on All projects, until the page reloads
  dateWindow: new Map(), // { start, end } picked for a project's charts, by project id, until the page reloads
  filters: { search: '', poc: '', status: '' },
  actionFilters: { search: '', poc: '', status: '', showDone: true },
  gantt: { zoom: null, critical: true, phases: true, baseline: false, detail: 'key', conflicts: true, holidays: true, lags: true },
  timelineScope: 'key',
  timelineConflicts: true,
  projectLabels: true, // project and phase on milestones, on All projects' Timeline and Gantt (FEAT-009), until reload
  keptPaths: new Set(), // projects whose phase paths stay on, on All projects' Gantt (D-086), until the page reloads
  composer: new Map(), // unsent update text, by task id
  historyDetail: false, // "Show every change" in the panel's history
  openSteps: new Set(), // merged history entries showing their steps, by entry id
  focusAfter: null,
  storage,
  render: () => {},
  renderDrawer: () => {},

  get actor() {
    return storage.get('tracker.name', '');
  },
  set actor(name) {
    storage.set('tracker.name', name || null);
  },
  // Which arrows All projects' Gantt draws (FEAT-014, D-070): 'none', 'cross' (between
  // projects, the default) or 'all'. Kept in this browser (D-110).
  get portfolioArrows() {
    const value = storage.get('tracker.portfolioLinks', 'cross');
    return LINK_CHOICES.includes(value) ? value : 'cross';
  },
  set portfolioArrows(value) {
    storage.set('tracker.portfolioLinks', LINK_CHOICES.includes(value) ? value : null);
  },
  // The Critical path control on All projects' Gantt (FEAT-014, D-085): 'off' (the
  // default) or 'each', every project's own path. Kept in this browser (D-110).
  get portfolioPath() {
    const value = storage.get('tracker.portfolioPath', 'off');
    return PATH_CHOICES.includes(value) ? value : 'off';
  },
  set portfolioPath(value) {
    storage.set('tracker.portfolioPath', PATH_CHOICES.includes(value) ? value : null);
  },
  // The task or phase whose drivers Whole portfolio shows (TASK-011, D-084, D-096), by id.
  // Kept in this browser (D-110); null when none is picked.
  get portfolioTarget() {
    return storage.get('tracker.portfolioTarget', null) || null;
  },
  set portfolioTarget(id) {
    storage.set('tracker.portfolioTarget', typeof id === 'string' && id ? id : null);
  },
  // The same on a project's own chart (D-098), one per project, kept in this browser.
  projectTarget(projectId) {
    const id = readObject(PROJECT_TARGETS)[projectId];
    return typeof id === 'string' && id ? id : null;
  },
  setProjectTarget(projectId, id) {
    const all = readObject(PROJECT_TARGETS);
    if (id) all[projectId] = id;
    else delete all[projectId];
    storage.set(PROJECT_TARGETS, Object.keys(all).length ? JSON.stringify(all) : null);
  },
  // "Show what drives this" (D-095): on a project's pages, that project's chart shows it;
  // anywhere else, All projects' Whole portfolio does. Opens that Gantt.
  showDrivers(id) {
    const projectId = ctx.route.projectId;
    if (projectId && ctx.project(projectId)) {
      ctx.setProjectTarget(projectId, id);
      ctx.go(`#/p/${projectId}/gantt`);
    } else {
      ctx.portfolioTarget = id;
      ctx.portfolioPath = 'portfolio';
      ctx.go('#/portfolio/gantt');
    }
  },
  // The target shown where the page is now: a project's chart or All projects' Whole portfolio.
  shownTarget() {
    const projectId = ctx.route.projectId;
    if (projectId) return ctx.projectTarget(projectId);
    return ctx.portfolioPath === 'portfolio' ? ctx.portfolioTarget : null;
  },

  // Where other projects' tasks were dragged on a project's Gantt (FEAT-012), as
  // [{ id, after }] in order. Kept in this browser only and never saved with the
  // project (D-066, D-101).
  linkedPlaces(projectId) {
    const all = readPlaces();
    return Array.isArray(all[projectId]) ? all[projectId].filter((p) => typeof p?.id === 'string' && typeof p.after === 'string') : [];
  },
  setLinkedPlaces(projectId, places) {
    const all = readPlaces();
    if (places.length) all[projectId] = places;
    else delete all[projectId];
    storage.set(LINKED_PLACES, Object.keys(all).length ? JSON.stringify(all) : null);
  },

  project(id) {
    return ctx.data.projects.find((p) => p.id === id);
  },
  // What All projects shows: hidden projects stay out unless asked for. Their own
  // pages, and the schedule's links to them, are left alone.
  portfolioProjects() {
    return ctx.showHiddenProjects ? ctx.data.projects : ctx.data.projects.filter((p) => !p.hidden);
  },
  hiddenProjectCount() {
    return ctx.data.projects.filter((p) => p.hidden).length;
  },
  // Cross-project links with both ends on show, so a count matches what's listed.
  portfolioLinks() {
    const shown = new Set(ctx.portfolioProjects().map((p) => p.id));
    return ctx.data.crossLinks.filter((l) => shown.has(l.fromProjectId) && shown.has(l.toProjectId));
  },
  findTask(id) {
    for (const project of ctx.data.projects) {
      const task = project.tasks.find((t) => t.id === id);
      if (task) return { project, task };
    }
    return null;
  },
  // Action items open in the same panel as tasks, so ctx.taskId can name either.
  findAction(id) {
    for (const project of ctx.data.projects) {
      const action = project.actions.find((a) => a.id === id);
      if (action) return { project, action };
    }
    return null;
  },
  hasOpenItem() {
    return !!(ctx.taskId && (ctx.findTask(ctx.taskId) || ctx.findAction(ctx.taskId)));
  },
  pocNames() {
    const names = new Set();
    for (const project of ctx.data.projects) {
      if (project.owner) names.add(project.owner);
      for (const item of [...project.tasks, ...project.actions]) if (item.pocName) names.add(item.pocName);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  },
  isFirm: (dep) => !!ctx.data?.firmLeads && isFirmLead(dep),
  isMobile: () => innerWidth <= 860,

  go(hash) {
    if (location.hash === hash) ctx.render();
    else location.hash = hash;
  },
  openTask(id) {
    ctx.taskId = id;
    ctx.render();
  },
};

// Set when the server isn't saving data, so projects are kept in this browser.
let local = null;

function applySnapshot(snapshot) {
  // A server restarted with another data file can have a lower revision.
  if (ctx.data && snapshot.serverId === ctx.data.serverId && snapshot.revision < ctx.data.revision) return;
  ctx.data = snapshot;
}

async function openLocalStore(serverState) {
  const store = new LocalStore({ firmLeads: serverState.firmLeads });
  if (store.damaged) toast('The projects stored in this browser could not be read, so they were set aside.', 'error');
  // A browser's first visit starts from whatever the server already has on file.
  if (!store.hasSavedCopy() && !store.damaged && serverState.projects.length) {
    try {
      const res = await fetch('/api/export');
      if (res.ok) store.importAll(await res.json(), 'replace');
    } catch {
      toast('Could not copy the server\'s projects into this browser.', 'error');
    }
  }
  return store;
}

export async function refresh() {
  const snapshot = STATIC ? { saving: false, firmLeads: true, projects: [] } : await fetchState();
  const useLocal = snapshot.saving === false;
  // The server restarted with the other SAVE_DATA setting, so start over in that mode.
  if (ctx.data && useLocal !== !!local) {
    location.reload();
    return;
  }
  if (useLocal) {
    local ??= await openLocalStore(snapshot);
    local.firmLeads = snapshot.firmLeads;
    local.load();
    ctx.data = local.snapshot();
  } else {
    applySnapshot(snapshot);
  }
  ctx.render();
}

async function fetchState() {
  const res = await fetch('/api/state');
  if (!res.ok) throw new Error('Could not load your projects.');
  return res.json();
}

// Downloads the export from this browser's copy. The server has none to offer.
export function exportFromBrowser(event) {
  if (!local) return;
  event.preventDefault();
  local.load();
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(new Blob([JSON.stringify(local.exportAll(), null, 2)], { type: 'application/json' }), `project-tracker-export-${stamp}.json`);
}

function applyLocally(method, path, body) {
  try {
    local.load();
    const result = applyChange(local, method, path, JSON.parse(JSON.stringify({ ...body, actor: ctx.actor || undefined })));
    ctx.data = result.body;
    ctx.render();
    return result.body;
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    toast(error instanceof HttpError ? error.message : 'That change could not be saved.', 'error');
    ctx.render();
    return null;
  }
}

// Sends a change. Failures show a toast and resolve to null, so callers can
// just check the result; the view re-renders from server truth either way.
export async function api(method, path, body = {}) {
  if (local) return applyLocally(method, path, body);
  let json = null;
  let failed = null;
  // Counted while out, so fields changed meanwhile keep what was typed (see `morph`).
  saving.count++;
  try {
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, actor: ctx.actor || undefined }),
    });
    json = await res.json().catch(() => ({}));
    if (!res.ok) failed = json.error || 'That change could not be saved.';
  } catch {
    failed = 'Could not reach the server. Your change was not saved.';
  } finally {
    saving.count--;
  }
  if (failed) {
    toast(failed, 'error');
    ctx.render();
    return null;
  }
  applySnapshot(json);
  ctx.render();
  return json;
}

// Picks up changes made in another tab or on another device.
export function listenForChanges() {
  if (!STATIC) listenToServer();
  // Another tab changed this browser's copy. A null key means storage was cleared.
  addEventListener('storage', (event) => {
    if (!local || (event.key !== STORAGE_KEY && event.key !== null)) return;
    local.load();
    ctx.data = local.snapshot();
    ctx.render();
  });
}

function listenToServer() {
  const events = new EventSource('/api/events');
  let connected = false;
  // Reconnecting means the server may have restarted, so reload what it holds now.
  events.onopen = () => {
    if (connected) refresh().catch(() => {});
    connected = true;
  };
  events.onmessage = (event) => {
    if (!local && ctx.data && Number(event.data) > ctx.data.revision) refresh().catch(() => {});
  };
}
