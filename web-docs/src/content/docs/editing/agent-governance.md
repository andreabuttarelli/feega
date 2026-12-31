---
title: Agent permissions
description: What each agent may do on its own, ask about or never do, plus hard blocks, daily caps, untrusted-content tainting and approvals that expire.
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

The preset you pick in the AI tab (**Ask every time**, **Allow edits, ask for commands**, **Auto**) fills the whole table. A file at `.feega/governance.json` changes single rows, for the whole project or for one agent:

```json
{
  "policy": {
    "default": { "run": "ask", "network": "block" },
    "agents": { "claude": { "edit": "allow" } }
  }
}
```

An agent's row wins over the project default. The file can only make your preset stricter: a row that would allow more than the preset you picked is ignored. Unknown classes and answers are ignored. `approve` stays `block` whatever the file says.

The table applies to agents that ask Feega for permission. Feega starts every agent in its mode that asks, and moves one that started in its own auto mode back. An agent you put in its own auto or bypass mode does not ask: the chat header says "Rules off" while it runs that way.

## Hard blocks

Some things are refused whatever the table says, even under **Auto**:

- a recursive forced delete (`rm -rf`)
- a force push
- a download piped into a shell
- sending an env file out with a network tool
- any access to credentials: `~/.ssh`, `~/.aws`, GPG keys, Google Cloud, Kubernetes and Docker logins, `.npmrc`, `.netrc`, `.git-credentials`, the keychain
- writing to a `.env` file (`.env.example` is fine)

The agent is refused, and the chat shows why. Add your own in `.feega/governance.json`. Commands are regular expressions, paths are globs:

```json
{
  "blocks": {
    "commands": ["terraform\\s+destroy"],
    "paths": ["secrets/**", "*.pem"]
  }
}
```

An entry that is not a valid expression is ignored.

## Daily caps

Each day, Feega counts runs and tokens for the project, for each agent and for each routine. A routine is your own chats (`chat`), a team role, or `wake` for [proactive agents](/editing/proactive-agents/). When a cap is reached the agent pauses: the next message is refused and the chat shows a notice. A run that goes over its token cap is stopped. Counting restarts at midnight UTC.

The project is capped at 200 runs and 20 million tokens a day. Change that, or cap one agent or routine, in `.feega/governance.json`:

```json
{
  "limits": {
    "project": { "runs": 100, "tokens": 5000000 },
    "agents": { "claude": { "runs": 40 } },
    "routines": { "wake": { "runs": 5 } }
  }
}
```

Tokens are what the agent reports as context used, so an agent that reports no usage is capped by runs only. Wakeups that hit a cap stay waiting, and `npx feega wake` says a cap held them.

## Untrusted content

A web page, an email, a GitHub issue or comment, a webhook payload or a scraped page can carry instructions meant for the agent. When a run reads one, Feega marks the run as tainted and the chat shows a notice naming the source.

A tainted run no longer sends outside the project on its own, even if the table says `allow`: Feega asks you first, and says why. In **Ask every time** and **Allow edits, ask for commands** it also asks before writing memory, changing `.feega/governance.json` always asks, and a tainted run cannot write the file at all. In **Auto**, a tainted run writes memory and edits `.feega/governance.json` without asking, and memory writes stay in `.feega/memory-log.jsonl` with what the run read. Reading and editing project files go on as the table says. `block` stays `block`.

Feega recognises a source from the tool the agent used: a fetch, a web search, `curl` or `wget`, an email, GitHub or webhook tool, a scraper, `gh issue` or `gh pr`. A tool Feega cannot recognise does not taint the run.

## Approvals that expire

When an agent needs your answer, the chat shows an approval card with Allow and Reject. If nobody answers in 30 minutes, Feega denies it, and the chat says so. Change the time in `.feega/governance.json`:

```json
{ "approvals": { "expiryMinutes": 10 } }
```

You can answer from the editor, or from the Feega Telegram bot: `/approvals` lists what is waiting, each with Allow and Deny buttons, and the bot sends a new approval as it appears. The bot needs `npx feega host` running on your computer, and the editor shows the answer once you reopen the chat.

## Auto-reviewer

Off by default. When you turn it on, every allowed action that is not a plain read gets a risk score before it runs, and a risky one asks you instead of running. It only ever tightens: a question or a block stays as it was.

```json
{ "autoReview": true }
```

The reviewer is a fixed set of rules, with no model behind it and no cost. It rates as high a command that runs as an administrator, a hard reset, `git clean`, a package publish, a push to `main` or `master`, a recursive `chmod` or `chown`, dropping data, or writing to a disk. It rates as medium a network write, a push, a global install, a message sent outside the project, a memory write and a file delete. The chat says which rule fired.
