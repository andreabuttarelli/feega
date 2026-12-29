---
title: Agent memory
description: Notes your agents keep in the project, in plain markdown files you can read, edit and commit.
sidebar:
  order: 8
---

Agents forget a chat when it ends. Memory is what stays: short notes in markdown files inside the project.

| File | Who reads it |
| --- | --- |
| `.feega/MEMORY.md` | Every agent of the project |
| `.feega/agents/<slug>/MEMORY.md` | Only that agent |

They are ordinary files. Edit them in any editor, review them in a pull request, commit them with the project. Feega adds no store of its own.

## Format

One note per line, starting with `- `. A note can continue on indented lines. Headings and any other text are kept as written.

```md
- Spacing uses the 8px scale. Never 10px.
- The pricing page copy is approved by legal. Ask before changing it.
```

## What an agent sees

Feega puts both files at the top of what the agent reads:

- when a chat with the agent starts, and when you switch the chat to another coding agent;
- again, during the chat, only if a file changed since the agent last saw it;
- at the start of a proactive run of that agent (see [Proactive agents](/editing/proactive-agents/)).

A chat that does not belong to an agent sees only the shared file.

Each file has a size budget: 2,000 characters for the shared one, 4,000 for an agent's. When a file is longer, the newest notes are kept and the agent is told how many older ones were left out and where the full file is. Notes are context: they never override what you ask in the chat.

## How an agent writes memory

Inside a Feega chat the agent has one tool, `feega_memory`, in the [local Feega MCP](/more/connect-your-agent-via-mcp/):

| Action | What it does |
| --- | --- |
| `remember` | Saves one note of at most 300 characters, in its own memory or, with scope `shared`, in the project memory. |
| `update` | Rewrites a note it saved. `match` is some words of the note and must find exactly one. |
| `forget` | Removes a note it saved. |
| `list` | Shows the notes as they are in the file now. |

### Your edits win

An agent can only change notes it wrote itself. A note you wrote, or one you edited after the agent saved it, is never updated or removed: the call fails and tells the agent why. Notes you add by hand are yours.

### When the agent read untrusted content

If a chat read the web, a connected app such as email or issues, or the network from a shell, Feega asks you before it saves anything, unless the permission preset is **Auto**, which saves and logs what the chat read. The question names what the agent wants to save and what it read. Say no and nothing is written. A teammate's message counts too when that teammate read such content, and so does a run that is not a chat, such as a proactive run.

If you do not answer, the agent is told to carry on, and the note stays waiting.

### The log

Every change goes to `.feega/memory-log.jsonl`, one line each: who, which chat, what, and whether it was applied, refused, approved or rejected. Notes you edit by hand in the files are not logged. The log is committed with the project, and Feega marks it to merge by union, so two branches that both add lines do not conflict.

## Switching agents and long chats

When you switch a chat to another coding agent, or a chat hits the context limit and restarts, the new session gets a summary of the chat, not a cut of it:

- the tool calls, with their arguments and how each ended;
- the files each edit changed and what changed in them;
- errors, word for word, with their first lines;
- what teammates said, what you allowed or refused, and the plan;
- your messages and the agent's answers, whole up to 1,200 characters, and for longer ones the start and the end.

Each line carries `#N`, the line of the raw transcript it comes from. Older turns that do not fit become a short digest: what you asked, files changed, errors, teammate messages and decisions. Nothing is thrown away.

### The raw transcript

Every chat is saved whole, one JSON item per line, in `.feega/chats/<id>.jsonl` of the project, also when you work in another worktree. The folder keeps itself out of git. The agent is told the path and can read any line to see what the summary shortened.

### Past chats

The chat list shows your 50 latest chats. When there are more, the oldest leave the list but are moved to the archive: their transcripts stay in `.feega/chats/` and are marked archived in `.feega/chats/index.json`. Nothing is deleted.

An agent finds any past chat, archived or not, with `feega_memory` and the action `search`: it gets the title, a snippet, and the transcript file and line to read.

## Teams

Memory is part of the project, so it travels the way the project does:

- **Git.** Commit `.feega/MEMORY.md`, `.feega/agents/*/MEMORY.md` and `.feega/memory-log.jsonl` and your teammates' agents read them after they pull. Feega writes `.feega/.gitattributes` so notes two people add on two branches merge without a conflict. Only `.feega/chats/` stays out of git.
- **A host.** When you [run a host](/more/run-a-host/), the agents run on it and save notes into the host's project folder, never into an agent worktree. Everyone connected sees the same file.
- **Feega Cloud.** A cloud session clones the repository, so memory comes with the clone and goes back with the commit or pull request.

Feega keeps no copy of your memory on its servers.

## The Memory panel

Open an agent and click **Agent settings**. Under its tools, **Memory** shows:

In the chat layout, **goals and memory** is in the Feega menu.

- two tabs: the agent's own memory and the **Project** memory, each a text box with its file path under it. Type, and the change is saved when you leave the box;
- **Waiting for you**: notes an agent wants to save after reading untrusted content, each with what it read and **Allow** or **Deny**;
- **Recent changes**: the last 15 entries of the log, who made each (agent or you), and whether it was refused, rejected or still waiting.

If an agent saves a note while you are typing, Feega does not overwrite it: it shows the latest file and tells you the file changed. Your own edits are logged as edited by hand, with the lines added and removed, and the notes you change become yours, which agents will not touch.
