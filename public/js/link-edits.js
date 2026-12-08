// A save sends a task's whole list of links, so one built before the last save finished
// would undo it. Edits wait their turn and apply to the list as saved. Until then, the
// panel shows them on top of it. An edit may be applied more than once, so must allow that.
// The panel and the Gantt's drag-to-link (FEAT-013) both save links through here.

import { api, ctx } from './ctx.js';
import { quickLink } from '../shared/link-check.js';

const linkEdits = [];
let linkSaves = Promise.resolve();

export const withLinkEdits = (task) => linkEdits.filter((e) => e.taskId === task.id).reduce((deps, e) => e.apply(deps), task.deps);

// Resolves to the saved reply, or null when the save was refused.
export function editLinks(taskId, apply) {
  const entry = { taskId, apply };
  linkEdits.push(entry);
  let result;
  linkSaves = linkSaves.then(async () => {
    const found = ctx.findTask(taskId);
    const saved = found ? await api('PATCH', `/api/tasks/${taskId}`, { deps: apply(found.task.deps) }) : null;
    linkEdits.splice(linkEdits.indexOf(entry), 1);
    // A refused edit was still showing when the refusal redrew the panel.
    if (!saved) ctx.render();
    result = saved;
  });
  return linkSaves.then(() => result);
}

// Adds "waits on predId, finish to start, no lag", as the panel's Add does.
export const addLink = (taskId, predId) => editLinks(taskId, (deps) => (deps.some((d) => d.taskId === predId) ? deps : [...deps, quickLink(predId)]));
