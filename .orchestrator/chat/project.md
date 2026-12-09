---
id: project
---

## you · 2026-12-03 18:52
start the local server for testing

## Claude · 2026-12-03 18:54
Started: **http://localhost:3000** (running in the background of this Claude session, `npm start`, default settings).

- `SAVE_DATA` is off, so each browser keeps its own projects. Your CSP V3 export is in `debug/` if you want to import it.
- It also listens on your network (`192.168.8.149`, `100.99.239.3`) with no password, as decided in D-017; TASK-001 tracks that.
- Client changes need only a tab reload; scheduler changes in `public/shared/` need a restart only when `SAVE_DATA` is on.

To stop it, ask me in the terminal.

## you · 2026-12-03 21:15
where is the unhide button?

## Claude · 2026-12-03 21:16
There isn't a separate unhide button: it's the **"1 hidden"** drop-down in the chart's toolbar (TASK-007, D-028). It only appears once something is hidden, on that project's **Gantt** and **Timeline**:

- open it and pick **Show all**, or **Show <task name>** to bring back just one;
- reloading the page also brings everything back, since hides last until reload (D-025).

On a window about 1400px wide, with From / To filled in, the toolbar wraps and the drop-down sits at the start of the **second line**, under the zoom buttons: easy to miss.

If you'd rather it look like a button (say "1 hidden · Show all" with the list in a menu), or sit somewhere else, press **Make it an item** on your message and it'll go through triage.

## you · 2026-12-04 21:52
is the dist being updated with every change?

## Claude · 2026-12-05 00:15
Yes. Every change that touches the app's code ends with `dist/project-tracker.html` rebuilt and committed:
- **Items I build myself:** I rebuild it before committing, so it's in that item's commit (BUG-010, FEAT-009).
- **Items built in parallel** (FEAT-007, FEAT-008): their helpers were told *not* to rebuild it, so the two branches couldn't conflict over that one generated file. I rebuilt it on master right after each merge, as its own commit ("Rebuild dist after FEAT-007" / "…FEAT-008").
- **Test-only changes** (BUG-008, BUG-009) don't change the app, so the file doesn't change.

**Checked just now:** I rebuilt it from master's current code and compared it with the committed file. They're the same apart from line endings.

**One wrinkle:** the build copies each source file byte for byte, and Git on Windows rewrites files with Windows line endings on checkout. So a rebuild can differ only in line endings, which changes nothing in how it works. If you'd like the file to come out byte-identical every time, the build could normalize line endings. Say so and I'll add it as an item.

## you · 2026-12-05 08:09
Provide a detailed summary how the critical path works especially with multiple tasks and subtasks under a project

## Claude · 2026-12-05 08:50
Here's how it works today, in the order the app works it out (all of it is in `public/shared/scheduler.js`).

**1. Earliest dates first (the forward pass).** Every task gets its earliest dates from its links, a start set by hand, or its dates (if tracked by dates). Only tasks with no subtasks are scheduled; a **summary** (a task with subtasks) simply spans from its earliest subtask's start to its latest subtask's finish.

**2. Each project has its own finish.** A project's finish is the latest finish of any of its tasks. Every task starts out allowed to finish as late as its own project's finish, counted on its project's calendar. Projects don't share a finish: a task in project A is never critical just because project B ends later.

**3. Latest dates, working backwards (the backward pass).** Going from the last task to the first, each link lowers how late the task before it can finish and still let the task after it keep its dates:
- **FS:** the earlier task must finish in time for the next to start (minus its lag); **SS:** start in time; **FF:** finish in time; **SF:** start in time for the other's finish.
- Leads and lags are counted on the link's own days (working or calendar), and each task's days on its own calendar, so links between projects with different days off are handled.
- A task with several links takes the tightest one.

**4. Float and the red path.** A task's **float** is the working days between its finish and that latest finish. It's **critical** (red on the Gantt) when its float is 0 or less and it isn't complete. A **summary** shows the smallest float of its open subtasks, and is critical if any of its subtasks is.

**How subtasks and summaries take part** (the part you asked about):
- **A link into a summary** applies to each of its subtasks. So if "Phase 2" waits for "Design", Design's latest finish is set by whichever Phase 2 subtask needs it soonest, usually the first one.
- **A link from a summary that depends on its finish** (FS, FF): the summary finishes with its last subtask. Only the subtask finishing last can push the link; the others have room until they'd finish after it.
- **A link from a summary that depends on its start** (SS, SF): the summary starts with its first subtask. While another subtask already starts early enough, a later one can't affect the link.
- **Example:** Project P has phases "Build" (subtasks Frame → Wire → Inspect, each FS) and "Fit-out", with Build → Fit-out (FS). P's finish is Fit-out's last subtask. Working back: Fit-out's first subtask sets the latest finish for Build, which applies to Build's last subtask, Inspect. That passes back to Wire and then Frame. If Wire also had a side task "Order panels" (Order panels → Wire, FS) that finishes 3 days before Wire needs it, Order panels has 3 days of float and isn't red, while Frame, Wire and Inspect are.

**Special cases:**
- **Complete tasks** are history: their links no longer hold anything back, and they're never red.
- **A task that won't move** (set by hand, or tracked by dates) keeps its dates even when a link says otherwise. The task before it is measured against where it actually sits, so if it already breaks that link, it shows **negative float**: how many days it must come earlier to mend it.
- **Links between projects** count the same way. A task in project A can be critical because it pushes a task in project B that drives B's finish.
- **Firm leads** (a negative SS or SF lag, if that setting is on) are a rule both ways: a task on one can slip only as far as its predecessor can, so the app repeats the backward pass until nothing changes.

**Phase paths** (the "Phase paths" box on the Gantt): each top-level summary (a phase) also gets its own path to its own finish, using only links between its own tasks. It's drawn in the phase's color where it isn't already red. It changes no float or health; it just shows what drives each phase's finish, even when that phase isn't on the project's critical path.

**Known gaps, both open:**
- **BUG-001** (being fixed now): when a summary has an SS or SF link out of its start, another subtask is taken to hold that start, even when that subtask is itself pushed along by the slipping one. Those tasks show **more** float than they really have: a slip can look safe when it moves the finish. Rare (5 in 5,000 random plans), but it's the risky direction.
- **BUG-002** (proposed fix on the item): in plans whose projects have different days off, float can come out a day or two **short**, so a task looks more urgent than it is.

## you · 2026-12-08 07:58
queued tasks should start after the task finished not after it merges

## Claude · 2026-12-08 07:58
Agreed, and that's how the queue runs: the next queued build starts as soon as the one before it is **done** (in review), not when you merge it. So FEAT-013 starts the moment FEAT-012 reaches review, then FEAT-015, TASK-009 and TASK-010, each when the one before reaches review. My earlier "starts after it" meant that.

The one exception is TASK-011: its plan says to wait for BUG-017, because it draws the same float. There "after" means after BUG-017 is fixed and merged, since an unmerged fix wouldn't be in TASK-011's branch. I asked about that in TASK-011's chat.

## you · 2026-12-08 17:50
where is FEAT 15 it doesn't appear to be in the most recent version

## Claude · 2026-12-08 17:50
FEAT-015 is merged into master (b9b01f1), and it's in `public/` and in `dist/project-tracker.html` (rebuilt 17:40). Where to find it:

- **Go to All projects → Gantt, and set Detail to "All tasks".** The eye only shows there (D-099). In Key items, the default, there's no eye, so it can look as if nothing changed.
- Point at a phase row's name: the eye appears at the right of the name. Hide it, and "1 hidden" appears in the toolbar with Show all.
- Hides now also last after a reload, on a project's own chart too.

Two other things that could hide it:
- **Your app server has been running since Dec 3** (`npm start`, no watch). The page files are read fresh on each request, so FEAT-015 should show after a reload (Ctrl+F5 to be sure). But the server loaded the shared scheduler code when it started, so BUG-014 and BUG-017's fixes, and anything the server checks when saving, are still the Dec 3 versions. **Restart it** (stop `npm start` in WebStorm and start it again) to run today's code.
- If you're opening `dist/project-tracker.html` from somewhere else, that copy may be older than today's.

## you · 2026-12-08 17:51
is it not available on the key items chart?

## Claude · 2026-12-08 17:51
Not the eye itself: by your answer in FEAT-015's round 3 (**D-099**), the eye is only in All tasks; in Key items you hide from All tasks or from the project's own chart. What *is* in Key items: anything you've hidden leaves Key items too, and the "N hidden" list with Show all is in the toolbar in both views.

If you'd like the eye in Key items as well (on the rows it lists, such as milestones and linked tasks, plus phase rows if Key items should show them), use **Make it an item** on your message and I'll triage it. It would change D-099.

## you · 2026-12-08 17:53
they should be hidable from the key items page too, and whole projects should be able to be hidden as well

## Claude · 2026-12-08 17:54
Two parts, one of which you already have:

- **Whole projects can be hidden already** (FEAT-008, verified): open the project, **Settings → "Hide from All projects"**. It leaves All projects (cards, Gantt, Timeline, Links), and "Show N hidden projects" at the top right brings them back. What you may be after is a quicker way, such as an eye on the project's row in the All projects Gantt (in both Key items and All tasks). That would be new.
- **Hiding from Key items** is new too: it changes D-099, which put the eye in All tasks only.

Both fit one item: press **Make it an item** on your message (or quick-add it), and I'll triage it. Some points to settle in its plan: should a project's eye on the chart set the same saved "Hide from All projects" flag (seen by everyone, in every tab) or only hide it in this browser, like task hides; and which rows in Key items get the eye.

## you · 2026-12-08 17:55
make an item

## Claude · 2026-12-08 17:55
I can't add items from Ask Claude myself; the item has to come from you. Under your 17:53 message ("they should be hidable from the key items page too…") there's a small **Make it an item** button: it copies that message into the Tracker's quick-add box. Press Add there, and I'll triage it straight away, with the two points from my last reply (saved flag or this browser only, and which Key items rows get the eye).

## you · 2026-12-08 18:02
I pressed make it an item and nothing was made, also you have made items before from ask claude

## Claude · 2026-12-08 18:02
You're right, sorry: I've made it now, **FEAT-017** (Hide tasks and phases from Key items, and whole projects from the All projects chart), triaged to charts, medium, in the inbox.

About the button: **Make it an item** doesn't create anything by itself. It switches to the Tracker and puts your message in the quick-add box at the top, and you still have to press **Add**. That's easy to miss, so it looked like nothing happened.
