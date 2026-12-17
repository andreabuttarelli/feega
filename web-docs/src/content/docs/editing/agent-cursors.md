---
title: Agent cursors
description: See each agent's cursor move over the page or element it works on, in Flows and in the Design view.
sidebar:
  order: 22
---

While an agent works, its cursor moves to the page or element it is on: its avatar, its name and a few words about what it does. Several agents can work at once, each with its own cursor.

## Where you see them

- **Flows.** The cursor lands on the element inside the page card, or beside the card when the agent names only the page. It works on live cards and on snapshots. Your camera never moves.
- **Design view.** The cursor lands on the element of the page you have open. Agents working on other pages do not show.

The cursor glides to its place and fades after about eight seconds without a move.

## How an agent shows where it works

- **Automatic.** When a Feega agent edits a file, its cursor goes to the element of that file. `feega_screenshot`, `feega_context selection`, `feega_variant create` and `feega_variant write` move it too.
- **`feega_point`.** The agent calls it with a route, and a selector or a source file and line to land on an element, plus a few words in `label`. Feega agents are told to call it before and while they work on a page or element.

`agent` is optional: inside a Feega agent chat the cursor is that agent's. From any other client, pass your name.
