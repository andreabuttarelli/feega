---
title: Agent team
description: Every agent in .feega/agents knows its teammates and can message them. Replies come back on their own.
sidebar:
  order: 7
---

Each agent in the rail is one markdown file in `.feega/agents/<slug>.md`, with a name, a role and a provider. Agents form a team: each one knows the others, and can send them a message and get an answer, without you relaying it.

The first agent exists in memory until you save, edit or remove an agent. Only then Feega writes the files into your project.

It runs on the coding agent and login you already use. Feega adds no model and no billing.

## The first agent

A project new to Feega starts with one agent, **Feego**, in the role of CTO, on the coding agent you have installed. It looks after the whole project. Add others from the plus button in the rail when you want to split the work.

Projects opened before this keep the four agents they had:

| Agent | Works on |
| --- | --- |
| Designer | UI, UX, copy, accessibility and translated texts. Leads the team. |
| Developer | Design system, performance, errors, responsive and QA. Reviews bigger work from the others, see [Ask your agent](/more/ask-your-agent/). |
| SEO & GEO | Meta, schema, citable content, languages and what AI agents read. |
| Growth | Real analytics data. |

Agents you create or edit are never touched. If you remove them all, they do not come back.

When the project opens, the agents only look. Feega checks the pages and, when it finds problems, the agent for each kind leaves one short message in its chat: design problems for the Designer, errors and phone layout for the Developer, links for SEO & GEO. With one agent, it gets all of them. Nothing is edited and no model runs until you answer yes. See [Agents ask first](/more/chat-with-your-agent/#agents-ask-first).

## What an agent knows

When a chat with an agent starts, its role prompt ends with a short **Your team** list: every other agent's name, slug, role and provider, read from `.feega/agents`. Add, rename or remove an agent and the others are told on their next message.

## How they talk

Two tools of the [local Feega MCP](/more/connect-your-agent-via-mcp/) are available to an agent inside its Feega chat:

| Tool | What it does |
| --- | --- |
| `feega_team` | Lists the agents of the project. |
| `feega_team message` | Sends a message to one of them, by slug. |

The message goes to the latest chat of that agent in this project, or starts one in the background. It is prefixed with who sent it, for example `From Designer: …`, and the agent works on it as a normal turn.

- With `wait`, the tool returns the agent's reply.
- Without it, the tool returns at once and the reply arrives later in the sender's chat as `Reply from Developer: …`, which starts a new turn there.

The agent you message can answer, or message others the same way.

## Chats of a group

In the Feega desktop app, chats that share a group can message each other, with or without a role. The chats you have on screen together are one group. A chat you put beside others joins them and leaves the group it was in. A chat you close while others stay on screen leaves the group. A group you switch away from as a whole is kept.

- Each chat knows the others: name, project and provider. It hears about a change at its next turn.
- It messages one of them and the reply comes back to its own chat, later. Both chats show who sent what, with that chat's name and face.
- The other chat works in its own folder with its own permissions. A message never answers a permission question.
- The other project must be open. When it is closed, the message is refused and says so.
- Chats outside the group, chats on other computers and other people's chats in a shared project cannot be reached.

The limits and **Stop** below apply here too, across projects.

In the VS Code extension and `npx feega` there are no groups.

## What you see

In each chat, a message from another agent is drawn apart from yours, with the sender's avatar and **From Designer**, or **Reply from Designer**.

An agent that is working on a message shows the same busy dot in the rail as any working agent. If you are not looking at that chat, nothing else happens: no notification for a finished turn. A request for permission still notifies you.

## Limits

Agents run on your own subscription, so a conversation is bounded:

| Limit | Value |
| --- | --- |
| Depth: agents in one chain, counted from your message | 4 messages deep |
| Messages between agents for one message of yours | 8 |
| Messaging yourself | Refused |
| Messaging an agent already in the chain (A to B to A) | Refused, with the reason sent to the sender |
| Waiting for an agent that is waiting for you | Refused |

A refused message comes back to the sender as an error, so it can answer with what it has.

**Stop** in any chat of the chain stops all of it: every working agent is cancelled and no further message is delivered. A new message from you starts a fresh count.

Agent messages only work in chats opened from Feega. An agent started from a terminal has the tools but no chat to send from, and says so.

## Agent states: Active, Hidden, Off

Click the three dots under the agents in the rail. The menu lists every agent on one line: the ones in the sidebar first, then hidden, then off. Click a name to open its chat, even when it is hidden. The eye shows or hides an agent in the sidebar, and the switch turns it on or off. A closed eye is Hidden, an off switch is Off.

| State | In the rail | Other agents can message it | Routines, triggers, webhooks, proactive work |
|---|---|---|---|
| Active | yes | yes | run |
| Hidden | no | yes | run |
| Off | no | no, they get "not available" | never start |

The state is one line in the agent file (`state: hidden` or `state: off`), so your team shares it through git. No line means Active. Turning an agent Off lets its current turn finish, then stops anything new. Feega tells you first if it has queued messages or running delegated work. Its chat history stays, and you can turn it on again from the menu. If a hidden agent needs your answer, the three dots show an orange dot.

Agents found in Claude Code and other apps appear in an **Import from** row at the bottom of the same menu. It opens the list: click an agent to read its description, model, tools and full instructions, then import it or ignore it. Ignored agents can be found again under **Ignored** there. Feega never imports by itself.

## Import agents you already have

Feega looks for agent definitions in the project and in your home folder, and offers them in the rail. When something is new, an icon with up to four avatars and a count appears right before the plus button. The first time, a card asks once whether to import them.

Open the icon to see **Found N agents**, grouped as **In this repo** and **On this machine**, each with its source app. Choose **Add** or **Ignore** per agent, or **Add all** and **Ignore all**. Ignored agents are remembered and not offered again.

| Source | Where Feega looks |
| --- | --- |
| Claude Code | `.claude/agents/*.md`, `~/.claude/agents` |
| Codex | `.codex/agents/*.toml`, `~/.codex/agents`, `~/.codex/prompts` |
| Cursor | `.cursor/agents`, `.cursor/rules`, `~/.cursor/agents` |
| Copilot | `.github/agents/*.agent.md` |
| OpenCode | `.opencode/agent`, `.opencode/agents`, `~/.config/opencode/agent` |
| Gemini CLI | `.gemini/agents`, `~/.gemini/agents` |
| Goose | `.goose/recipes`, `~/.config/goose/recipes` |
| Roo Code and Kilo Code | `.roomodes`, `.kilocodemodes` |
| Windsurf | `.windsurf/rules` |
| OpenHands | `.openhands/microagents`, `~/.openhands/microagents` |
| AGENTS.md | `AGENTS.md` at the project root |

Feega reads only these agent folders and files. It never opens settings, tokens or credentials, and never changes or moves your originals.

An imported agent is a normal file in `.feega/agents` with a `source:` line pointing at the original. Its name, role and instructions come from the source, and when you edit the source Feega updates the agent. An edit you make in Feega stays until the source changes again. If the source is deleted, the agent stays as it is.

Feega agents have a name, a role, a provider and instructions. A source model or tool list is not enforced: the agent runs on the matching coding agent if it is installed, otherwise on the first one that is, and a `note:` line in the file says what was not carried over.
