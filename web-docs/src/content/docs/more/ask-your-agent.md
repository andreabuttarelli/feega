---
title: Ask your agent
description: Select an element, ask your coding agent to change it, and review its work in an isolated copy before anything reaches your files.
sidebar:
  order: 8
---

Select an element in the preview and click **Ask agent** in the right bar, next to **Copy for agent**. Feega opens the [agent chat](/more/chat-with-your-agent/) with the element already attached: its file and line, selector, the path from the page down to it, its computed styles and a screenshot of just that element. Type what you want, such as "make it rounder", and send.

The problem cards' **Ask agent to fix** buttons use the same entry. They fill the message box with the problem and the files involved.

It needs a git repository. Without one, Feega says so and the agent works in your files directly, as in any other chat.

## The agent works in a copy

A note above the message box says **The agent edits a copy of your project. Nothing lands until you approve.** Click **Edit directly** to send that message as an ordinary chat message instead.

Each run gets its own git worktree, beside your project in `.feega-worktrees/<id>`, on a branch named `feega/agent-<id>`. It starts from your current [Feega session](/editing/feega-sessions/) checkpoint, so the agent sees the edits you made in Feega. Your working tree, your branch and your index are never touched while the agent works, and several agents can run at once without touching each other.

The agent's file writes go to its copy, including those made through the Feega MCP server. The copy has the files git tracks. Ignored files such as `node_modules` and `.env` are not in it.

## Where agents work

The setting **Agents work in** (`feegaInspect.agentCheckout`) picks the place:

| Choice | What happens |
| --- | --- |
| **A separate worktree** | The default, described above. Every chat gets its own worktree on its first message and keeps it: later messages in the same chat work in the same copy and the replies stay in the same chat. |
| **The main checkout** | The agent edits your files directly, like an ordinary chat. Its edits show up in **Changes**, where you can undo them. There is no review card. |

In the main checkout, the fixes Feega starts on its own begin one at a time: the next one waits until no agent is busy.

## Follow an agent

Above the message box a banner says "Working in its own copy" with a **Follow** button. Follow switches the canvas, Changes and Layers to the agent's worktree so you watch its edits live; the banner then reads "Following" with **Back to main checkout**. When the agent finishes, the banner keeps **Follow** and adds **Apply** to bring the changes into your checkout.

A green dot blinks beside an agent in the rail, the chat header and its run card while it works. A count on the avatar (up to 9+) shows finished runs you have not read; opening that agent's chat clears it, and it survives a reload.

On the run card, **Follow** moves Feega to the agent's copy while it works: the preview restarts from it and updates as the agent writes files. A coloured border surrounds the editor and a label at the top reads `Following <agent>`. Following ends when the agent finishes. Once a run is ready for review the button reads **Open worktree**: it moves Feega to the copy and stays there, labelled `<agent> · worktree <id>`.

Click **Back to main** to return to your project at any time. Approving or rejecting a run takes you back first, and so does the run disappearing.

The copy has no `node_modules`: Feega installs dependencies for the preview the same way as for your project.

## Review before it lands

When the agent finishes, one slim row appears under its last message. It reads `3 files changed`: click it to see every file it added, changed or deleted, with the same diff as in the **Changes** tab. When nothing changed it reads `No changes`.

Your dev server runs from your own folder, so the preview shows the change only after you approve.

| Button | What it does |
| --- | --- |
| **Approve** | Applies the diff to your files as one Feega edit. It is a step in **Changes**, marked **by agent**, and you can undo it. |
| **Reject** | Deletes the copy and its branch. Nothing changes in your files. |
| **More › Ask again** | Sends a follow-up message to the same agent, in the same copy. The row then shows the combined result. |
| **More › Open worktree** | Moves Feega to the copy and stays there. |

With no changes there is no **Approve** or **Reject**, only **Ask again** under **More**.

**Stop and discard** replaces the buttons while the agent is still working.

If you changed one of those files yourself after the run started, Feega lists it and applies nothing. It never merges for you. Reject the run, or ask again.

## In git

An approved run is one commit on the session ref, titled `Feega by agent: <your request>`, with the trailer `Co-authored-by: <agent> (via Feega) <noreply@feega.app>`. [Apply](/editing/feega-sessions/) carries the same trailer into the commit on your branch.

Feega removes the copy and its branch when you approve or reject, and removes any left over by a crash the next time it opens. A copy whose run is still working or waiting for review is kept when you close the editor, see [Agents keep running](#agents-keep-running). It never uses `git stash`, `git reset --hard` or `git clean`.

## Agents keep running

A running agent survives closing the VS Code window, reloading the extension and quitting the desktop app. Each run lives in a small background process that owns the agent, so closing the editor does not close the agent. Nothing goes through tmux, and it works on macOS, Linux and Windows.

When you reopen the editor and the project, Feega finds the run by its chat, replays what the agent did while you were away and keeps streaming from there. A permission the agent asked for while you were away is still waiting, and shows up for you to answer. A run that finished while you were away keeps its answer and its review row: the files changed show as usual and you can approve or reject them. If your system allows notifications, Feega also tells you the agent finished.

The background process exits 10 minutes after its run ends if you have not reopened the editor, and Feega removes leftover files of processes that are gone the next time it opens. Rejecting a run, deleting its chat or switching the chat to another agent stops only that run. While nobody is attached, the agent can read and write files inside its own copy; edits it makes to your main checkout while the editor is closed are not recorded in **Changes**.

The setting **Agents keep running** (`feega.agents.keepRunning`) picks the behavior:

| Choice | What happens |
| --- | --- |
| **Even after the editor closes** (`always`) | The default, described above. |
| **Only while the editor is open** (`whileOpen`) | Closing the editor stops the agent, as before. |

The run's transcript is kept in `~/.feega/runs/<chat id>.jsonl` while the run lasts.

## Attach files

Drop any file or folder on the message box, paste files from the clipboard, or drag a file from the VS Code Explorer or an editor tab. While you drag, the box shows **Drop here**. VS Code only lets a webview take a drop while you hold Shift, so the box adds "Hold Shift to drop into Feega".

| What you attach | What the agent gets |
|---|---|
| PNG, JPG, WebP, GIF | The image itself |
| PDF, text and code files | A copy in `.feega/attachments/<chat>/` (git-ignored), named in the message like an `@file` mention |
| A file from the Explorer, an editor tab or Finder (desktop app) | Its path, relative to the project, with a chip showing the file name |
| A folder | Its absolute path, so the agent explores it. Nothing is copied |
| Binary or unknown types | A copy, with a note that it may not be readable |

A message takes up to 10 attachments, 5 of them images. Images can be up to 5 MB and other files up to 20 MB; folders have no size limit. When something is left out, the box says which file and why.

## Ask by voice

On the canvas, a small mic sits inside the Ask agent pill. Click it, say what you want, click again: the words are transcribed locally in whatever language you spoke and sent with the element attached. Set up as in [Dictation](/more/chat-with-your-agent/#dictation).

In the floating bar at the bottom, **Ask agent** does the same for the current selection. With nothing selected it opens the Designer chat.
