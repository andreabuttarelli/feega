---
title: Personas
description: Define your buyers once. Agents play them in tests and review your screens in their voice.
sidebar:
  order: 13
---

A persona is one of your buyers: a role, goals, frustrations, a device, how patient they are and what they would pay. Define them once. Feega's agents then play them in [Test with agents](/editing/test-with-agents/) and review single screens as them.

Feega spends no model credits. Your own coding agent does the thinking over Feega's MCP.

## Where they live

Each persona is one markdown file in `.feega/personas/<slug>.md`, next to your page variants. They are shared through git and any agent can read them.

```md
---
name: "Mia"
role: "Head of design"
company_type: "12 person agency"
goals: "Compare plans"
frustrations: "Hidden fees"
device: phone
tech_savvy: 4
patience: 2
price_sensitivity: 5
would_pay: "20 euro a month"
---
Reads docs first. Hates popups.
```

`tech_savvy`, `patience` and `price_sensitivity` go from 1 to 5. `device` is `desktop`, `phone` or `tablet`. The text below the frontmatter is free notes. Edit the files by hand or in the editor: both stay in sync.

## Manage personas

Open **Personas** in the left mode rail. **Manage personas** in the Agents side panel and the Flows bottom bar open it too. Each persona is a card you edit in place. **Add persona** creates one, and each card can be duplicated or deleted.

Every persona has a pixel avatar, drawn from its name and shown on cards, pins, findings and swarm runs. The shuffle button on a card draws a new one and stores it as `seed` in the persona file.

## Generate from my site

Click **Generate from my site**. Your agent calls `feega_personas_suggest`, which returns your README, the copy of your home page and your route list, drafts 3 or 4 personas, and saves them with `feega_personas_write`. Without an agent chat, the button copies the prompt.

## Use them in tests

`feega_swarm_start` takes `slugs`, the slugs of saved personas. Each one plays with its own goal and device, and a starting mood from its profile: patience sets the starting patience, tech savvy sets the starting confusion, and price sensitivity shapes how they react to a price. **Try without agent** also uses your saved personas when you have some.

## Review a screen

Ask your agent to review a page as a persona, or pick **Review as** in the page bar. The agent calls `feega_review_screen` with a `route`, a `persona` and optionally a `device`. It gets the screenshot and outline of `feega_look` plus the persona profile, and writes a UI and UX review in that persona's voice.

Each problem is stored with `feega_review_note` (`route`, `selector` or `source`, `text`, `severity`, `persona`). Notes are saved in `.feega/reviews.json`.

## See the notes where you edit

A note with a source shows in the editor pinned to its element, with the persona's avatar. Click the avatar to read it, **Fix with agent**, or **Resolve**.

When you edit the file a note points at, the note becomes **maybe fixed**. Click **Re-review** and the agent reviews the changed screen again as the same persona, then resolves or updates the note. **Fix with agent** asks the agent to make the change and to check the note again afterwards.

## One list of findings

The Agents side panel lists the notes of test runs and review notes together. Filter by persona or by page.
