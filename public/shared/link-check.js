// Which tasks a new finish-to-start link from a task can go to (FEAT-013): the tasks that
// could be made to wait on it. Saving refuses a task waiting on itself and any link that
// makes a loop, and the panel offers no task already waiting on it, so those are left out
// (D-082). Loops are worked out over the graph the scheduler uses: a task takes the links
// of every summary above it, and a summary follows its subtasks.

export function linkTargets(projects, fromId) {
  const byId = new Map();
  const children = new Map();
  for (const project of projects) for (const task of project.tasks) byId.set(task.id, task);
  if (!byId.has(fromId)) return new Set();
  for (const task of byId.values()) {
    if (!task.parentId || !byId.has(task.parentId)) continue;
    if (!children.has(task.parentId)) children.set(task.parentId, []);
    children.get(task.parentId).push(task.id);
  }
  const parentOf = (id) => {
    const p = byId.get(id).parentId;
    return p && byId.has(p) ? p : null;
  };
  const leavesOf = (id) => (children.has(id) ? children.get(id).flatMap(leavesOf) : [id]);

  // Edges point the way time runs: predecessor -> each subtask that inherits the link,
  // and subtask -> its summary. `into` keeps them backwards, to walk to what leads here.
  const into = new Map([...byId.keys()].map((id) => [id, []]));
  for (const [id, task] of byId) {
    if (children.has(id)) {
      for (const kid of children.get(id)) into.get(id).push(kid);
      continue;
    }
    const deps = [...(task.deps ?? [])];
    const seen = new Set([id]);
    for (let p = parentOf(id); p && !seen.has(p); p = parentOf(p)) {
      seen.add(p);
      deps.push(...(byId.get(p).deps ?? []));
    }
    for (const dep of deps) if (byId.has(dep.taskId)) into.get(id).push(dep.taskId);
  }
  // Everything that already leads to the task: a link from it into any of these would
  // close a loop.
  const leadsHere = new Set([fromId]);
  const queue = [fromId];
  while (queue.length) {
    for (const prev of into.get(queue.pop())) {
      if (leadsHere.has(prev)) continue;
      leadsHere.add(prev);
      queue.push(prev);
    }
  }

  const targets = new Set();
  for (const [id, task] of byId) {
    if (id === fromId) continue;
    if ((task.deps ?? []).some((d) => d.taskId === fromId)) continue;
    // The link goes on this task, so each task under it would wait on `fromId`.
    if (leavesOf(id).some((leaf) => leadsHere.has(leaf))) continue;
    targets.add(id);
  }
  return targets;
}

export const canLink = (projects, fromId, toId) => linkTargets(projects, fromId).has(toId);

// The link the drag makes: finish to start, no lag (D-108). Its day unit is left to saving,
// which gives a new link the waiting task's project default, as the panel's Add does.
export const quickLink = (fromId) => ({ taskId: fromId, type: 'FS', lag: 0 });
