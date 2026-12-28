---
title: The first opening
description: What Feego asks the first time you open Feega, what it sets up, and what it never touches.
sidebar:
  order: 3
---

The first time you open Feega you see your own app in the Editor, with the chat of your agent open next to it. The agent is called **Feego**. It says what it found in your project: the framework, the pages and the components. Then it asks what you want to do first.

No model runs for this. The greeting comes from files on your computer, and you can use the editor right away.

## Desktop app with no project

The chat is on the left, with bring in a design, clone, template and your recent folders. On the right, **open a folder** or **new project**. Recent folders include the ones recently opened in VS Code, Cursor or Windsurf on this computer. Feega only reads that list.

## Pick what you want to do

Six tiles, two by two, each with an icon, a name and one line.

**Surprise me** starts at once. Feego makes a board of posts in your style, then the one other thing that fits your project most: a map when there are many pages, a table when there are data files. It says why in one sentence.

Or pick one or more of the others, or write to Feego in your own words. The numbers 1 to 6 on the keyboard pick them too.

| Choice | Where it takes you |
| --- | --- |
| Change the UI | Editor. Click an element and edit it. |
| Check the UX | Flows. A map of the main paths of your app. |
| Design freely | Boards. Moving posts in your colours, with your font and a component. |
| Work with data | Data. A table of the data files in your project, or a CSV you bring in. |
| A view made for you | Data. Numbers, a chart or a list you describe. |

Feega leaves out what cannot work yet. An app that is not running gets no map.

**Not now** closes the question. It does not come back.

## Do you already have a design somewhere?

After you pick, Feego asks a second question when it can help: **Figma** or **Just the code**. It does not ask when tokens from Figma are already in the project, when the project has an agent team in `.feega/agents`, or when you answered it once. **Skip** goes on without answering.

**Figma** opens **Import from Figma**. Sign in if you are signed out, connect Figma for the team, paste the file link, review the table and apply. When the tokens are written, Feego says how many came in and offers **Build it with them**, which carries on with what you picked. **Cancel** takes you back to the question. Your colours and fonts from Figma are then used for the board and the rest of the setup.

**Just the code** carries on with your first answer.

## The first board

The board opens with three or four large posts. The words come from your app, the colours from your brand, and each has a moving picture: a planet, a sunset, contour lines, a flower, ribbons or tiles. Your colours, your font and one of your components sit in a row below.

They are normal frames. Double click a title to rewrite it. Click the picture and the **Shader** section on the right changes the picture, speed, size and colours. Export gives a still image. The pictures stop while you move the canvas, when they are off screen, and when your system asks for less motion.

In projects where Feega cannot run frames, such as Next.js, the posts are still pictures.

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
