---
title: Agent permissions
description: A table of what each agent may do on its own, ask about or never do, set per agent with project defaults.
sidebar:
  order: 60
---

Every tool call an agent makes belongs to one action class. Each class has one answer: `allow`, `ask` or `block`.

| Class | What it covers |
|---|---|
| `read` | Reading and searching files |
| `edit` | Editing, deleting and moving files |
| `run` | Commands, and any tool Feega does not recognise |
| `network` | Fetching pages |
| `send` | Messages and actions that leave the project: Composio actions, email, Slack, Telegram |
| `memory` | Writing to an agent's memory |
| `approve` | An agent approving a proposal or permission. Always `block` |

The preset you pick in the AI tab (**Ask every time**, **Allow edits, ask for commands**, **Allow all**) fills the whole table. A file at `.feega/governance.json` changes single rows, for the whole project or for one agent:

```json
{
  "policy": {
    "default": { "run": "ask", "network": "block" },
    "agents": { "claude": { "edit": "allow" } }
  }
}
```

An agent's row wins over the project default, and the project default wins over the preset. Unknown classes and answers are ignored. `approve` stays `block` whatever the file says.

The table applies to agents that ask Feega for permission. An agent started in its own bypass mode does not ask, so keep it out of that mode.
