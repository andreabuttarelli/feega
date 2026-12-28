---
title: Swipes
description: Decide one thing at a time on what your agents prepared, before anything touches your files or leaves your computer.
sidebar:
  order: 22
---

Swipes is a full-window dialog with one card at a time, on the same dotted ground as the Feega homepage. Open it from the stack icon in the rail (the badge counts what waits) or press Option+S. Esc closes it. New cards pulse the badge and never open the dialog on their own.

Chat agents do not write UI files (`.svelte`, `.vue`, `.astro`, `.tsx`, `.jsx`, `.css`, `.scss`, `.html`) straight to your source. Their edits become a [proposal](/editing/proposals/), one per turn, and land here. Other files, and everything you edit by hand, are written directly.

## A card

![A Swipes card with a live page preview](/swipes/card.png)

The agent, the project and **Details** on top, one whole picture, then the question, what happens if you say yes and the risk or undo line. The ground takes the project's colour and turns orange or blue as you drag. Wide windows put the picture and the text side by side. The thing you decide on:

- **Page change:** the page as it is **Now**, wiping once to **New**. Switch under the picture, or hold the picture or Space to see Now. With reduced motion it rests on New. Click it to open it large with **Before** and **After** and a **Desktop** or **Phone** switch.
- **Problem:** what broke and a suggested fix, with the page thumbnail and the element boxed when it is known.
- **Finished run:** the summary, a thumbnail for each page it changed, and **2 files** to open each file's diff, as in the Changes panel. A run with no diff shows the count as plain text.
- **Message:** to, subject and text, scrolling in the box. Nothing is sent until you say yes.
- **Question:** what an agent asks, what it found and the page of the first finding.

Equal things are grouped on one card and decided together. With nothing waiting, the card says what the agents are doing and offers **Ask an agent**.

## On the phone

When you open the Feega phone app with decisions waiting, the cards sit over your chats. **Show chats** puts them aside and the stack icon brings them back. With nothing waiting you see the chats.

A card can ask a question in the agent's own words, with **If you say yes**, **What changes** and a **Details** page. Without a brief from the agent it shows the title and the pictures.

Tap the bell over the cards to allow notices. The app icon then shows how many decisions wait, and if you leave some open the phone reminds you after 30 minutes. A decision made while the app is closed does not notify you yet.

## Decide

| Gesture | Key | Button | What happens |
|---|---|---|---|
| Drag right | → | The primary button | Yes: does what its label says. |
| Drag left | ← | The cross | No: discards it. |
| Drag up | ↑ | The refresh arrows | Change: the box becomes a field. What you type goes to the agent's chat with the card attached. |
| Drag down | ↓ | The clock | Later: moves it to the end. |

Enter opens **Details**, the agent's longer explanation, when it wrote one. Esc closes it.

Z or the quiet **Undo** in the corner undoes the last decision for real: an accepted change puts the files back, a discarded one comes back as ready. Things that cannot be undone, such as a sent message, say so. A risky yes asks once more and never on a fast swipe. If a yes fails, the card stays with the reason.

Right-click, or press and hold, the agent's face to hush that agent or a kind of card. Hushed cards stop appearing.

Open a routine from the background tasks list to see **routines** in the Feega menu: each routine with its next run, runs today, last run and an on/off switch.

## What the agent knows

Each chat turn tells the agent which cards still wait for you, with their id, title and page, so it does not offer them again or assume they are applied. After you decide, the next turn says so. `feega_variant` `proposal_list` reports the same list.

Agent runs that finished work in their own worktree appear as cards too. Yes merges the run into your checkout, No removes its worktree and branch.

When the project has a GitHub remote and `gh` is signed in, a finished run opens a pull request into your current branch, with the summary and the files as its description. Yes squash-merges it, pulls your branch and removes the worktree.

## Don't suggest this again

On a card, **Don't suggest this again** tells every Feega agent to stop proposing that idea in this project. Saying the same in chat does it too. The list is in the agent's settings, where you can remove a line. It is kept in `.feega/never-again.json`.

## Project goals

Each project keeps a short list of goals, short term and long term, under **goals and memory** in the Feega menu, and in an agent's settings. The list is read-only: ask an agent in chat to add, reword or close one, then say yes to its card. Every chat and every agent that starts on its own reads them.

An agent never changes the list itself: it proposes to add, change or close a goal as a card, and nothing is written until you say yes. A goal can come with the apps it needs, a view and a routine, shown on the card with how often it runs, its model and whether that model is included or metered. You connect the apps yourself. A yes adds the view and the routine, switched on; each run still asks you first. Drag the card up to ask for another model.

Work an agent starts on its own names the goal it serves; without one it is not proposed, except serious bugs and security risks. What you ask in chat is done as before. A declined goal proposal is not suggested again. A goal untouched for 60 days comes back as **Still valid?**; no leaves it as it is. The list is kept in `.feega/goals.json`.
