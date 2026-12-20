---
title: Proposals
description: Finished work from your agents, waiting as a page variant you accept or discard.
sidebar:
  order: 21
---

A proposal is an agent's finished work on one page, kept as a [page variant](/editing/page-variants/). Nothing reaches your files, and nothing is committed to your branch, until you accept.

## The inbox

When a proposal is ready, a Proposals (N) entry appears in the more menu (three dots) next to the page address. With nothing ready the entry is not there.

Each row shows one line about the change, the agent that made it and the page. Three actions:

- **Open** shows the variant in the editor, on its page.
- **Accept** applies the variant to the real files as one change. It shows in Changes and can be undone. If a file changed after the variant began, Feega refuses and names the file.
- **Discard** deletes the variant.

In Flows, a dot next to a page name means a proposal is ready for it.

## Where they live

Proposals are JSON files in `.feega/proposals/` in your project. Accepted and discarded ones stay there as a record.

## Offer one from an agent

An agent that made a variant with `feega_variant create` and `feega_variant write` offers it with `feega_proposal create`: the variant id, its own name and one line. `feega_proposal list` shows every proposal and its state: ready, accepted, discarded or failed.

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

`npx feega wake [dir]` works through the waiting requests without opening the editor, one per run. When nothing is waiting and nothing changed since the last check, it exits at once: no dev server and no agent, so no tokens. Otherwise it starts the dev server, runs the agent whose role fits on your own Claude Code or Codex, inside a new page variant, then stops the server and leaves a ready proposal.

The agent may read the project and write into its variant only. It cannot edit project files, run commands or commit, and a run that changes the files anyway is recorded as failed with its variant discarded. A run stops after ten minutes. Two wakeups never overlap. No usage statistics are sent.

The project needs to have been opened in Feega once, so there is a baseline to compare against.

### Run it in the background

`npx feega wake --install` registers one background job for you that runs the check every 30 minutes and when the project git history moves. It uses a LaunchAgent on macOS, a systemd user timer on Linux and a scheduled task on Windows. On macOS Feega first says that the job shows under Background Items in System Settings. Installing again replaces the job, so there is one per user, pointing at the folder you ran it in. `npx feega wake --uninstall` removes it and every file it wrote. Nothing is installed unless you run `--install`. The job keeps `FEEGA_TELEMETRY` and `DO_NOT_TRACK` as they were when you installed it.

### Settings and budget

Wakeups are on by default and conservative: at most 3 runs a day and 200000 tokens a run, counted from your own agent. The settings are kept in `.feega/signals/wake.json` on this computer, and Git ignores them.

| Command | Does |
|---|---|
| `npx feega wake --status` | Shows the settings, the runs used today and why waiting requests were held |
| `npx feega wake --pause 1h` | Stops runs for an hour. `--pause tomorrow` stops them until midnight, `--resume` lifts it |
| `npx feega wake --off` | Turns wakeups off. `--on` turns them back on |
| `npx feega wake --budget 5` | Sets the runs a day |
| `npx feega wake --skip new-commits` | Never runs that kind of signal. `--unskip` undoes it |

While paused, off or over budget, a waiting request stays waiting and nothing runs. `--status` says which. A run that passes its token cap is stopped and recorded as failed. A skipped signal is dropped.
