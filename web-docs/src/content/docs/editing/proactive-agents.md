---
title: Proactive agents
description: Agents that wake on a signal, work in a page variant and leave a proposal, with a background job, a tray, notifications and a budget you set.
sidebar:
  order: 23
---

Agents normally work when you ask. Proactive agents notice when something changes in the project and ask you first. After your yes they do the work in a [page variant](/editing/page-variants/) and leave it as a [proposal](/editing/proposals/) for you to accept or discard. Nothing is committed to your branch and no file changes without your yes. When nothing changed, nothing happens and nothing notifies you.

Projects in Feega Cloud can also [work by themselves](/editing/routines/#by-itself-in-feega-cloud).

## Ask first

A wakeup does not run a model. For each waiting request the agent leaves one short message in its chat, for example `Noticed new commits on /. Want me to look into it? About 40k tokens.`, and the request is done. Answer yes and the agent does the work in a variant, within that budget. Answer no, or nothing, and nothing runs. The same signal is not asked again for 7 days. See [Agents ask first](/more/chat-with-your-agent/#agents-ask-first).

Wakeups use your own Claude Code or Codex, so Feega spends no model tokens of its own. They send no usage statistics, and `FEEGA_TELEMETRY=0` or `DO_NOT_TRACK=1` stay respected.

## What wakes an agent

Feega watches the project for signals and queues one request per signal, for the agent whose role fits it. The same signal never queues twice, and a project that did not change queues nothing.

| Signal | Agent |
|---|---|
| A new commit | Developer |
| A page not covered by any flow | Developer |
| An editing session left idle for ten minutes | Designer |
| DESIGN.md older than the styles | Designer |

Requests wait in `.feega/signals/` (git ignores it). `feega_proposal signals_pending` lists them for an agent.

## Wake an agent from the terminal

`npx feega wake [dir]` works through the waiting requests without opening the editor. When nothing is waiting and nothing changed since the last check, it exits at once: no dev server and no agent, so no tokens. Otherwise it leaves the question for each request and exits, with no model run. The question waits in the agent's chat and shows when you next open Feega. After your yes, Feega starts the dev server, runs the agent whose role fits on your own Claude Code or Codex, inside a new page variant, then stops the server and leaves a ready proposal.

The agent may read the project and write into its variant only. It cannot edit project files, run commands or commit, and a run that changes the files anyway is recorded as failed with its variant discarded. A run stops after ten minutes. Two wakeups never overlap. No usage statistics are sent.

The project needs to have been opened in Feega once, so there is a baseline to compare against.

### Run it in the background

`npx feega wake --install` registers one background job for you that runs the check every 30 minutes and when the project git history moves. It uses a LaunchAgent on macOS, a systemd user timer on Linux and a scheduled task on Windows. On macOS Feega first says that the job shows under Background Items in System Settings. Installing again replaces the job, so there is one per user, pointing at the folder you ran it in. `npx feega wake --uninstall` removes it and every file it wrote. Nothing is installed unless you run `--install`. The job keeps `FEEGA_TELEMETRY` and `DO_NOT_TRACK` as they were when you installed it.

### Settings and budget

Wakeups are on by default and conservative: at most 3 runs a day and 200000 tokens a run, counted from your own agent. Both are only where the settings start: change them with `--budget` and `--tokens`, or in the Feega tray menu. The settings are kept in `.feega/signals/wake.json` on this computer, and Git ignores them.

| Command | Does |
|---|---|
| `npx feega wake --status` | Shows the settings, the runs used today and why waiting requests were held |
| `npx feega wake --pause 1h` | Stops runs for an hour. `--pause tomorrow` stops them until midnight, `--resume` lifts it |
| `npx feega wake --off` | Turns wakeups off. `--on` turns them back on |
| `npx feega wake --budget 5` | Sets the runs a day |
| `npx feega wake --tokens 50000` | Sets the tokens a run may use before it is stopped |
| `npx feega wake --data` | Turns on the data agent. `--no-data` turns it off again. It is off until you turn it on |
| `npx feega wake --skip new-commits` | Never runs that kind of signal. `--unskip` undoes it |

While paused, off or over budget, a waiting request stays waiting and nothing runs. `--status` says which. A run that passes its token cap is stopped and recorded as failed. A skipped signal is dropped.

## The tray (desktop app)

The Feega desktop app keeps an icon in the menu bar (system tray on Windows and Linux). Closing the window hides it and the app keeps running; Quit in the tray menu, or Quit Feega in the app menu, ends it.

The menu shows, for the projects you have open:

- The agent that is working and one line of what it does.
- Each ready proposal with its agent, project and one line, and two actions: Open (brings Feega to that project) and Discard (deletes the variant).
- Pause 1 hour and Pause until tomorrow, or Resume while paused. A pause applies to every open project.
- Wake settings…, also under the Feega menu.

With nothing going on the menu is just the pauses, Wake settings and Quit.

### Notifications and opening Feega

When a proposal becomes ready you get one notification, and only one: nothing for progress, nothing for a run that found no change or failed. The text names the agent and the one line.

- **Desktop app:** the notification comes from the app, even with the window closed, as long as Notifications is on in Settings. Clicking it brings Feega to that project. Feega also answers links of the form `feega://proposal?dir=<project folder>&id=<proposal id>` the same way, launching the app first if it is closed.
- **`npx feega wake` or the background job:** the job sends an operating system notification itself (macOS, Linux `notify-send`, Windows balloon tip). That notification does not open Feega when clicked. Turn on `--auto-open`, or the checkbox in Wake settings, and the job opens the proposal link instead, which launches the desktop app on the project.

`npx feega wake --auto-open` and `--no-auto-open` change it. Each proposal is announced once, whichever of the two gets there first.

### Wake settings

A small window for the active project with the same settings as `npx feega wake`, stored in the same `.feega/signals/wake.json`: wakeups on or off, runs a day and tokens a run (type any number; 3 and 200000 are only where they start), pause for an hour or until tomorrow or resume, and the signal kinds never to wake for. It also shows the status text that `--status` prints, including why waiting requests were held.

## The data agent

With `npx feega wake --data` each check also looks at your Data views, in Data mode, without running an agent, so it costs no tokens. It proposes a view for a `content` or `data` JSON or CSV file that no view shows, and flags a view that does not parse or that shows a file that has not changed in a month. Each finding is a card in the overview. Accepting it writes the proposed view files into `.feega/views`, nothing else. It never approves a functions file, turns on changes or confirms a change: if an accepted proposal changes a functions file, you approve that file again yourself.

