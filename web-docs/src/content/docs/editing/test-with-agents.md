---
title: Test with agents
description: Send a few simulated visitors through your pages and read where they got stuck. Your own coding agent plays them.
sidebar:
  order: 12
---

Test with agents runs a few personas on the real pages of your project. Each has a goal, such as "Sign up for the product", a device and a start page. You see a cursor per persona moving on the Flows canvas, and a note wherever one struggles.

Feega spends no model credits. The thinking is done by your own coding agent (Claude Code, Codex, Cursor) over Feega's MCP.

## Start a test

1. Open Flows and click **Test with agents**.
2. Type a goal for each person, or pick a suggested one. Switch a person to Phone if they should use the small screen.
3. Choose the page they start on.
4. Click **Start test**.

Up to six people run at the same time. Each one stops at 12 steps.

## Let your agent play

Feega must be open in the project and your agent connected to Feega's MCP. Tell it:

> Run the Feega swarm test.

The agent calls two tools in a loop until the test is finished.

- `feega_swarm_next` returns the next person that needs a decision: the goal, the step, a screenshot of their card, the URL and the links, buttons and inputs on the page, each with a ref. People are served in turn.
- `feega_swarm_act` sends one action for that person: `click` (ref), `type` (ref, text), `scroll` (dy), `go` (url), `note` (text, severity) or `done` (success, summary).

The cursor moves to the element on the card and acts. The result shows in the next turn.

The agent behaves like the person, leaves a `note` where the person struggles, and ends with `done`. It types test data only, never real credentials. `go` only works inside your project.

## Try without an agent

**Try without agent** runs a built-in pilot that follows the goal words and fills forms with fake data. Use it to see how the test looks.

## Read the results

When everyone is done, a panel lists who got what they came for and every note, with its page. **Fix with agent** writes a prompt for that note. Nothing is sent until you send it.

**Replay saved test** appears when the project has a `.feega/swarm.json` scenario, and plays it back as recorded.
