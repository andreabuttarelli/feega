---
title: The first opening
description: What Feego asks the first time you open Feega, what it sets up, and what it never touches.
sidebar:
  order: 3
---

The first time you open Feega you see your own app in the Editor, with the chat of your agent open next to it. The agent is called **Feego**. It says what it found in your project: the framework, the pages and the components. Then it asks what you want to do first.

No model runs for this. The greeting comes from files on your computer, and you can use the editor right away.

## Pick what you want to do

You can pick more than one, or write to Feego in your own words.

| Choice | Where it takes you |
| --- | --- |
| Change the UI | Editor. Click an element and edit it. |
| Check the UX | Flows. A map of the main paths of your app. |
| Free design and marketing | Boards. A board with your colours, fonts and components. |
| Work with data and tables | Data. A table of the data files in your project, or a CSV you bring in. |
| A view made for you | Data. Numbers, a chart or a list you describe. |

Feega leaves out what cannot work yet. An app that is not running gets no map.

**Not now** closes the question. It does not come back.

## Say yes to the setup

Feego lists every step and the folder it writes in: `.feega/flows/`, `.feega/boards/` or `.feega/views/`. Untick what you do not want, then press **Set it up**, or **Later**.

The setup runs on Claude Code, with your own login and plan. Until it ends, that agent can read your project and write only in those folders. Changes to the code of your app, shell commands, web pages and other agents are refused.

Codex and OpenCode can change files without asking, and Feega cannot take that away from them. So it does not run the setup with them, or with any other agent it cannot hold. You can still ask them for things in the chat.

If no coding agent is installed, Feego says so and shows how to get one. You can keep editing by hand without it.

## Follow the agent

When an agent works in another part of Feega, it asks if you want to follow it.

- **Follow**: the view moves with the agent. Scroll or click anywhere in the editor and you have control again. **Follow again** takes you back.
- **I'll carry on myself**: your view stays where it is. A dot on the rail shows where there is new work.

You follow one agent at a time. Click its avatar at the bottom of the canvas to pick another. The yes lasts until that piece of work is done.

You see the cursor of the agent, with its name and colour, on what it is working on. With reduced motion turned on in your system the cursor moves without the animation.

## When it is done

Feego links what it made and gives you one thing to try. If your project shows that you use Linear, Notion, PostHog, Figma, Google Analytics or GitHub, it offers to connect it and says what it noticed. You sign in to those apps yourself, and you can skip them.

It also offers to sign in to Feega. You need that to connect apps, keep projects in sync and share live, not to edit.

If a step did not work, Feego says what is missing. The next time you open the project it asks once, in one line, if it should finish.
