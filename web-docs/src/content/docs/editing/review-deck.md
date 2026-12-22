---
title: Swipes
description: Decide one thing at a time on what your agents prepared, before anything touches your files or leaves your computer.
sidebar:
  order: 22
---

Swipes is a full-size dialog with one card at a time. Open it from the stack icon in the rail (the badge counts what waits) or press Option+S. Esc closes it. New cards pulse the badge and never open the dialog on their own.

Chat agents do not write UI files (`.svelte`, `.vue`, `.astro`, `.tsx`, `.jsx`, `.css`, `.scss`, `.html`) straight to your source. Their edits become a [proposal](/editing/proposals/), one per turn, and land here. Other files, and everything you edit by hand, are written directly.

## A card

Each card has a title in plain words, one line with who prepared it and why, and the thing itself taking the room:

- **Page change:** the live page, with **Before** and **After** and a **Desktop** or **Phone** switch.
- **Problem:** what broke, the screen, and a suggested fix.
- **Finished run:** the summary and the pages it changed.
- **Message:** the email as it will be sent, to whom and why. Nothing is sent until you say yes.
- **Question:** what an agent asks and what it found.

Equal things are grouped on one card ("all 3") and decided together. The header says where you are ("1 of 3"). With nothing waiting, Swipes says what the agents are doing and offers **Ask an agent**.

## Decide

| Gesture | Key | Button | What happens |
|---|---|---|---|
| Drag right | → | The primary button | Yes: does what its label says. |
| Drag left | ← | No | No: discards it. |
| Drag up | ↑ | Change | Opens a field in the bar. What you type goes to the agent's chat with the card attached. |
| Drag down | ↓ | Later | Moves it to the end. |

Z or the quiet **Undo** next to the count undoes the last decision for real: an accepted change puts the files back, a discarded one comes back as ready. Things that cannot be undone, such as a sent message, say so. A risky yes asks once more and never on a fast swipe. If a yes fails, the card stays with the reason.

The **...** menu hushes an agent or a kind of card. Hushed cards stop appearing.

Routines sit behind **Routines** in the header: each routine with its next run, runs today and history, **On/Off** and **Run now**.

## What the agent knows

Each chat turn tells the agent which cards still wait for you, with their id, title and page, so it does not offer them again or assume they are applied. After you decide, the next turn says so. `feega_variant` `proposal_list` reports the same list.

Agent runs that finished work in their own worktree appear as cards too. Yes merges the run into your checkout, No removes its worktree and branch.

When the project has a GitHub remote and `gh` is signed in, a finished run opens a pull request into your current branch, with the summary and the files as its description. Yes squash-merges it, pulls your branch and removes the worktree.
