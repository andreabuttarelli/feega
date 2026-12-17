---
title: Test with agents
description: Send a few simulated visitors through your pages and read where they got stuck. Your own coding agent plays them.
sidebar:
  order: 12
---

Test with agents runs a few personas on the real pages of your project. Agents create the personas themselves when they run a test: there is no personas screen to fill in. Each has a goal, such as "Sign up for the product", a device and a start page. You see a cursor per persona moving on the Flows canvas, and a note wherever one struggles.

Feega spends no model credits. The thinking is done by your own coding agent (Claude Code, Codex, Cursor) over Feega's MCP.

## Let the plugin run it

The Feega plugin ships a `feega-test` skill, and the `/feega-test` command in Claude Code. Ask "test my app with AI personas" and the agent opens Feega on the project, finds the main flows, uses the personas in `.feega/personas/` or drafts three or four from your landing page and README, runs a few teams one after the other (at most three runs), and reports the blockers, where each persona got stuck, who would buy, and the top fixes with page and element. It offers to fix them. Runs use your agent tokens.

## Start a test

Ask your agent. In the agent panel or in Claude Code, say for example:

> Test the signup with 3 personas: a skeptical founder on desktop, a designer on phone, a PM in a hurry.

The agent starts the run with `feega_swarm_start`. Click **Test with agents** in Flows to open the test panel on the right of Flows. Close it with the cross, and bring it back with **Results** in the bottom bar. Until a run exists it shows a short prompt, **Copy prompt** with that example, and **Try without agent**.

Up to six people run at the same time. Each one stops at 12 steps.

## Let your agent play

Feega must be open in the project and your agent connected to Feega's MCP. Tell it:

> Run the Feega swarm test.

The agent can start the test itself with `feega_swarm_start`, or play one you started. It then calls two tools in a loop until the test is finished.

- `feega_swarm_start` starts a run: a list of personas, each with a `goal` and optionally a `name`, a `device` (desktop or phone) and a `start` route, `slugs` of saved personas (`.feega/personas/<slug>.md`), and a `pilot` (agent by default, or demo). Flows must be open in the editor, and the Agents side panel shows the run.
- `feega_swarm_stop` stops the run, like **Stop test** in the tab.
- `feega_swarm_report` returns the finished run as markdown, the same text as **Copy report** in the test panel in Flows.
- `feega_swarm_next` returns the next person that needs a decision: the goal, the step, a screenshot of their card, the URL and the links, buttons and inputs on the page, each with a ref. People are served in turn.
- `feega_swarm_act` sends one action for that person: `click` (ref), `type` (ref, text), `scroll` (dy), `go` (url), `note` (text, severity) or `done` (success, summary).

The cursor moves to the element on the card and acts. The result shows in the next turn.

The agent behaves like the person, leaves a `note` where the person struggles, and ends with `done`. It types test data only, never real credentials. `go` only works inside your project.

## Moving between pages

When a click or a `go` lands on another page, the person does not stay on the old card. Their cursor flies along the flow edge to the card of the new page in about a second, the edge lights up in their colour and leaves a fading trail, and they carry on from there. If the new page has no card yet, Feega adds one next to the old one, with an edge. The pages a person has visited show as a breadcrumb next to their name.

The camera stays where you put it. Turn on **Follow** next to **Stop test** and it follows one person at a time at about half zoom, panning along the edge during a flight, and moves to another person only after a short hold. Any pan, zoom or wheel turns Follow off. Click a person's name tag on the canvas, or their avatar in the results, to move the camera to them once.

## Moods

Each person has four meters from 0 to 100: patience, satisfaction, frustration and confusion. They start from a trait, so a skeptical visitor starts with less patience. A tiny bar for each meter shows next to the name on the canvas, and hovering it shows the exact values.

The meters change in two ways. Feega applies fixed rules from what it sees: a slow page costs patience, an error or a 404 raises frustration, going back to the same page raises confusion, a step with no progress costs patience, and reaching a page that matches the goal, or finishing, raises satisfaction. The agent also reports its own judgement with the `mood` field of `feega_swarm_act`, at most 20 per meter per step, with a short reason.

When patience reaches 0 or frustration reaches 100, the person gives up: "abandoned at /pricing, step 4" with the last reason.

## The closing interview

When a person is done or gives up, the agent sends `done` with a `verdict`, answered as that person and grounded in what it saw: `would_buy` (yes, maybe, no), `would_sign_up`, `need_fit` (1 to 5), `price_reaction` if a price was seen, `trust` (1 to 5), `top_objection`, `what_would_change_my_mind`, `quote` and `nps` (0 to 10).

## Try without an agent

**Try without agent** in the test panel in Flows runs your saved personas, or three default people when you have none, with a built-in pilot that follows the goal words and fills forms with fake data. It is free. Use it to see how the test looks.

## Read the results

While the test runs, the test panel in Flows lists each person with their mood meters and the pages they visited. When everyone is done, it shows buy intent, average need fit and NPS, and the most common objection. Each person has their verdict, a pull quote, badges and a sparkline of their moods, with the page where the mood dropped most. Notes on those pages come first. **Copy report** copies everything as markdown. An objection of "None" is left out of the summary and the report. **Fix with agent** writes a prompt for that note. Nothing is sent until you send it.

**Replay saved test** appears when the project has a `.feega/swarm.json` scenario, and plays it back as recorded.

## Past runs

The test panel in Flows keeps the last 10 runs of the project: date, people, and how many would buy. Open one to read its report, or copy it. They stay after you close Feega.
