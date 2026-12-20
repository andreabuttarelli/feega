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
