---
title: Ask your agent
description: Select an element, ask your coding agent to change it, and watch its changes land in your project and undo them from Changes.
sidebar:
  order: 8
---

Select an element in the preview and click **Ask agent** in the right bar, next to **Copy for agent**. Feega opens the [agent chat](/more/chat-with-your-agent/) with the element already attached: its file and line, selector, the path from the page down to it, its computed styles and a screenshot of just that element. Type what you want, such as "make it rounder", and send.

The problem cards' **Ask agent to fix** buttons use the same entry. They fill the message box with the problem and the files involved.

## The agent works in your project

The agent you talk to edits your project folder, the same files the canvas shows. There is no copy and no worktree for a message, so a question costs nothing extra and every change appears on the canvas and in **Changes**, where you can undo it. The agent's file writes, including those made through the Feega MCP server, go to your folder.

A small, clear change (one element or file: a text, a colour, a spacing) is made at once, in your folder: no worktree, no subagent, no plan, one look at the result and a line or two of answer.

Bigger work, such as a page layout, several files, a flow, or versions and proposals, is reviewed before you see it. The agent does not review itself: it hands the request, the diff and the page to a fresh reviewer, who looks at the page on desktop and phone with `feega_screenshot` and `feega_check` and never sees the author's reasons. The reviewer is the teammate whose role is QA (the Developer in the default team), or else a read-only subagent. If the team has no such teammate and reviews come often, the agent offers once to add a Reviewer and adds it only after your yes.

The reviewer checks that the change does what you asked, what breaks on desktop and phone, the project's style, console errors, contrast and cut text, and names at most three faults, or says "good". The agent fixes them in one round, never a loop, and tells you in one line, such as "Reviewed by Developer, fixed 2 things", plus anything it left. No review when you say you are in a hurry, only ask a question, or the day's budget is nearly used.

Feega never starts a fix on its own. It proposes one in the agent's chat and waits for your yes, see [Agents ask first](/more/chat-with-your-agent/#agents-ask-first). The fixes you approve begin one at a time: the next one waits until no agent is busy.

A green dot blinks beside an agent in the rail and the chat header while it works. A count on the avatar (up to 9+) shows finished runs you have not read; opening that agent's chat clears it, and it survives a reload.

A message you have not sent is kept with the project's private Feega data, never in your repository, and is back in the box when you open the project again. Attached files are not kept.

## Agents keep running

A running agent survives closing the VS Code window, reloading the extension and quitting the desktop app. Each run lives in a small background process that owns the agent, so closing the editor does not close the agent. Nothing goes through tmux, and it works on macOS, Linux and Windows.

When you reopen the editor and the project, Feega finds the run by its chat, replays what the agent did while you were away and keeps streaming from there. A permission the agent asked for while you were away is still waiting, and shows up for you to answer. A run that finished while you were away keeps its answer. If your system allows notifications, Feega also tells you the agent finished.

The background process exits one minute after its run ends if you have not reopened the editor, and Feega removes leftover files of processes that are gone the next time it opens. Deleting a chat or switching the chat to another agent stops only that run. While nobody is attached, edits the agent makes to your project while the editor is closed are not recorded in **Changes**.

If the agent stopped too, for example after a crash, the chat says the answer was interrupted and shows **Try again**. It sends your last message once more, with its images. Feega never sends it by itself, because an answer costs money.

The setting **Agents keep running** (`feega.agents.keepRunning`) picks the behavior:

| Choice | What happens |
| --- | --- |
| **Even after the editor closes** (`always`) | The default, described above. |
| **Only while the editor is open** (`whileOpen`) | Closing the editor stops the agent, as before. |

The run's transcript is kept in `~/.feega/runs/<chat id>.jsonl` while the run lasts.

## When an agent reaches its usage limit

The chat pauses and continues by itself after the limit resets. It shows the time, for example **Paused until 17:10**. The agent keeps what it already did and carries on from there. Your request is not sent a second time.

- **Resume now** tries again at once.
- **Cancel** ends the pause. The chat then shows **Try again**.
- You can also switch the chat to another provider, or send a new message.

Feega reads the reset time from the agent's message or from its usage windows. When there is none, it tries again after 5, 15, 30, 60 and 120 minutes, then stops and says so.

Feega must be open at that time. If it was closed, the chat continues when you open the project again. A chat you stopped or archived never continues by itself.

## Keeping the computer awake

While at least one agent is in a turn (a chat, a delegated run, a worktree run or a routine), Feega keeps the computer from falling asleep, so you can leave, follow from your phone and find the work done. The screen may still turn off. When the last turn ends, or an agent has waited ten minutes for your answer, the computer may sleep again. Feega holds nothing for the whole day just because it is open. The working line of the chat then says **Keeping your Mac awake** in its details.

Two settings control it:

| Setting | Default | What it does |
| --- | --- | --- |
| **Keep the computer awake while agents work** (`feega.agents.keepAwake`) | on | Holds the computer awake during turns, as above. |
| **Stay reachable from my phone** (`feega.agents.stayReachable`) | off | With a phone paired and the computer plugged in, keeps it awake the whole time Feega runs, so the phone can always reach it. On battery it does not. |

Nothing is held on battery under 20%. A closed laptop lid still puts the computer to sleep. In the desktop app the hold goes through Electron. For `npx feega`, `npx feega host`, the VS Code extension and a run that outlives the editor, Feega uses the system's own tool: `caffeinate` on macOS, `SetThreadExecutionState` through PowerShell on Windows, `systemd-inhibit` on Linux. Where that tool is missing, Feega says so and the computer sleeps as usual. The hold is tied to the Feega process: if Feega quits or crashes, the system drops it.

## Attach files

Drop any file or folder on the message box, paste files from the clipboard, or drag a file from the VS Code Explorer or an editor tab. While you drag, the box shows **Drop here**. VS Code only lets a webview take a drop while you hold Shift, so the box adds "Hold Shift to drop into Feega".

| What you attach | What the agent gets |
|---|---|
| PNG, JPG, WebP, GIF | The image itself |
| PDF, text and code files | A copy in Feega's folder for this project (`~/.feega/attachments/`), named in the message like an `@file` mention |
| A file from the Explorer, an editor tab or Finder (desktop app) | Its path, relative to the project, with a chip showing the file name |
| A folder | Its absolute path, so the agent explores it. Nothing is copied |
| Binary or unknown types | A copy, with a note that it may not be readable |

A message takes up to 10 attachments, 5 of them images. Images can be up to 5 MB and other files up to 20 MB; folders have no size limit. When something is left out, the box says which file and why.

## Ask by voice

On the canvas, a small mic sits inside the Ask agent pill. Click it, say what you want, click again: the words are transcribed locally with blood-stt (falling back to Apple speech, your cloud provider or Whisper when needed) and sent with the element attached. Set up as in [Dictation](/more/chat-with-your-agent/#dictation).

In the floating bar at the bottom, **Ask agent** does the same for the current selection. With nothing selected it opens the Designer chat.
