// A date change that would affect other tasks waits here for Apply or Cancel. The panel
// and the Gantt both draw from it, and it belongs to the open task: moving to another
// task, or closing the panel, drops it. A link dragged on the Gantt that would move tasks
// (FEAT-013, D-068) waits here too, as `link`: the task it waits on.

import { ctx } from './ctx.js';
import { toast } from './util.js';
import { previewTaskEdit } from '../shared/preview.js';
import { canLink, quickLink } from '../shared/link-check.js';

let held = null;
let drawn = null; // the preview, until the data changes underneath it

export function previewEdit(taskId, fields) {
  try {
    return previewTaskEdit(ctx.data, taskId, fields);
  } catch {
    return null; // saving would refuse it, and saying why is left to that
  }
}

export function dropEdit() {
  held = null;
  drawn = null;
}

// Holds the edit if it affects other tasks. Otherwise, returns false for it to save as usual.
export function proposeEdit(taskId, fields) {
  dropEdit();
  if (!previewEdit(taskId, fields)?.affectsOthers) return false;
  held = { taskId, fields };
  return true;
}

// The links a task would have with the new one added, built from the plan as it is now.
const withLink = (taskId, predId) => ({ deps: [...ctx.findTask(taskId).task.deps, quickLink(predId)] });

// Whether a preview moves any task, the one the link goes on included, or causes a
// conflict on another task.
export const movesTasks = (preview) => !!preview && (preview.affectsOthers
  || preview.self.fromStart !== preview.self.start || preview.self.fromEnd !== preview.self.end);

// Holds a new link onto `taskId` from `predId` if it would move tasks, and returns true.
// Otherwise, returns false for it to save at once. `chart` is the project whose chart it
// was made on, for the note afterwards.
export function proposeLink(taskId, predId, chart = null) {
  dropEdit();
  if (!canLink(ctx.data.projects, predId, taskId)) return false;
  if (!movesTasks(previewEdit(taskId, withLink(taskId, predId)))) return false;
  held = { taskId, link: predId, chart, fields: withLink(taskId, predId) };
  return true;
}

// What's waiting, worked out afresh if another tab or person has changed the plan.
export function heldEdit() {
  if (!held) return null;
  if (held.taskId !== ctx.taskId || !ctx.findTask(held.taskId)) {
    dropEdit();
    return null;
  }
  if (drawn?.data !== ctx.data) {
    // A held link is added to the task's links as they are now, so nothing saved since is undone.
    const stillLinks = !held.link || canLink(ctx.data.projects, held.link, held.taskId);
    if (stillLinks && held.link) held.fields = withLink(held.taskId, held.link);
    const preview = stillLinks ? previewEdit(held.taskId, held.fields) : null;
    if (!preview) {
      const what = held.link ? 'that link' : 'that date change';
      dropEdit();
      toast(`The plan changed, so ${what} no longer applies.`, 'error');
      return null;
    }
    drawn = { data: ctx.data, preview };
  }
  return { ...held, preview: drawn.preview };
}
