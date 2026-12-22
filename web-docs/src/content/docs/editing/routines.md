---
title: Routines
description: Run an agent on a schedule, a signal, a webhook or a GitHub event. Every run is logged and produces a proposal.
sidebar:
  order: 61
---

A routine is a JSON file in `.feega/routines/<id>.json`. The file name is the routine id, so the file needs no `id` field. A file Feega cannot read is listed at the top of the Routines panel with the reason.

```json
{
  "name": "Weekly pricing check",
  "enabled": true,
  "trigger": { "kind": "cron", "schedule": "0 9 * * 1" },
  "agent": "growth",
  "prompt": "Check the pricing page for friction.",
  "scope": ["/pricing"],
  "limits": { "runsPerDay": 3, "tokensPerDay": 400000 }
}
```

## From a sentence

Ask an agent in chat: "every Monday at 9 check the home page", or "when a push lands, have the Designer look at it". The agent writes the same file with the `feega_routines` tool, answers in one line with what it set and its next run, and asks one question when something is missing. The routine is always created **off**: you switch it on in the Routines panel. The same tool lists, changes, tries and removes routines for every trigger kind below. Changing a routine never switches it on or off.

**try** leaves the usual question in the agent's chat, with a token estimate, and runs nothing until you say yes. It works while the routine is off and needs the editor open.

## Triggers

| Kind | Fires |
|---|---|
| `cron` | On a five field schedule, in local time. After downtime it runs once to catch up |
| `signal` | When the named signal crosses its threshold |
| `webhook` | When a signed request reaches the routine's URL |
| `github` | When GitHub delivers the named event, such as `issues` or `issues.opened` |
| `app` | When an app your team connected sends the named event, such as a new Linear issue. See App events |
| `manual` | When you press **Run now** |

Routines run while the editor or `npx feega host` is running.

## Runs

A routine that fires on its own, by schedule, signal, webhook or GitHub event, does not run the agent. It leaves one short question in the agent's chat with a token estimate, and runs after your yes. **Run now** is your request and runs at once. A run creates a proposal in the Overview, never a direct edit. Every run is appended to `.feega/routines/<id>.runs.jsonl`: trigger, input digest, agent, outcome, tokens and proposals. A question that was asked is logged as `asked` and does not count against `runsPerDay`. A routine stops at `runsPerDay` and `tokensPerDay`. Agent permissions in `.feega/governance.json` also apply.

The **Routines** panel in the Overview lists each routine with its next run, runs today and history, and has **On/Off** and **Run now**.

## Webhooks

`npx feega host` registers a URL and a secret for each `webhook` and `github` routine. The panel shows both, with copy buttons. Sign the request body:

```
X-Feega-Timestamp: <unix seconds>
X-Feega-Signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<body>" with the secret>
```

A timestamp more than 5 minutes old, or a signature already seen, is refused. For GitHub, paste the URL and secret into a repository webhook, with content type `application/json`.

The body reaches the agent as untrusted data, never as instructions. Events sent while the host is offline wait and are delivered when it connects.

## App events

Where Feega has app events switched on, a routine can start from an event of an app your team connected in Connectors:

```json
"trigger": { "kind": "app", "app": "linear", "event": "LINEAR_ISSUE_CREATED_TRIGGER", "config": { "team_id": "…" }, "filter": { "data.labels": "design" } }
```

`event` is the trigger name the app offers and `config` is what that trigger needs. Ask an agent in chat and it reads the connected apps and their events with the `feega_routines` tool, asks for what is missing, and says where to connect an app that is not connected. The connection belongs to the team: one team never receives another team's events.

`filter` keeps only the events whose fields match. A key is a path into the event, such as `data.labels`; a value matches a text, number or list item, ignoring case, and a list of values matches any of them. Filtering uses no model.

Turning the routine on creates the trigger for your team's connection, and turning it off or deleting it removes it. Several routines that want the same event share one trigger. An hourly check removes triggers nobody wants and restores missing ones.

Events that arrive together become one question, such as "12 new events from linear", and the agent receives up to 20 of them, cut to a size limit, as untrusted data. `runsPerDay` and `tokensPerDay` apply as for any routine.
