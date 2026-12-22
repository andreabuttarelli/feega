---
title: Review deck
description: Swipe through every change an agent made, one card at a time, before it touches your files.
sidebar:
  order: 22
---

The Overview screen opens on a deck of cards. Each card is one change waiting for review: a [proposal](/editing/proposals/) from an agent, or an edit a chat agent made to a UI file.

Chat agents do not write UI files (`.svelte`, `.vue`, `.astro`, `.tsx`, `.jsx`, `.css`, `.scss`, `.html`) straight to your source. Their edits become a proposal, one per turn, and land on the deck. Other files, and everything you edit by hand, are written directly as before.

## A card

- A preview of the page at desktop width. Hold **Hold for before** (or the `B` key) to see the page without the change.
- One line about the change, the agent and the page.
- The number of files it touches.
- Several versions of the same thing show as one card with a version pager.
- A change that spans pages shows one preview per page, with a pager.

A count on the Overview header says how many cards wait. With none, the deck says "Nothing to review".

## Decide

| Gesture | Key | What happens |
|---|---|---|
| Drag right | → | Accept: applies the change to your files. |
| Drag left | ← | Discard: deletes the change. |
| Drag up | ↑ | Open the change in the editor to tweak it by hand. |
| Drag down | ↓ | Ask the agent for another version. |

Accept and Discard wait four seconds. **Undo** or ⌘Z in that window brings the card back and nothing is written. When a card holds several versions, accepting applies the one you see and discards the rest.

## What the agents did

Below the deck, each agent has a line: changes accepted, discarded and still to review, for **Today** or **This week**, with its latest changes and the suggestions it has not acted on yet. Click a change to bring its card to the front, or a suggestion to open its page.

## What the agent knows

Each chat turn tells the agent which cards still wait for your review, with their id, title and page, so it does not offer them again or assume they are applied. After you accept or discard a card, the next turn says so. `feega_variant` `proposal_list` reports the same status and decision time.

Agent runs that finished work in their own worktree appear in the same deck. Accept merges the run into your checkout, Discard removes its worktree and branch, Tweak opens the run in the editor, and Another version asks the agent in that chat. The run card shows the agent summary and the number of files, not a live page preview.

When the project has a GitHub remote and `gh` is signed in, a finished run opens a pull request into your current branch, with the summary and the files as its description. The card shows the PR number. Accept squash-merges it, pulls your branch and removes the worktree and branch. Discard closes the PR and deletes the remote branch. Without GitHub the card is the review: Accept merges the run locally and the card links to how to connect GitHub.

## Swipe overlay

The deck opens as a centred Swipe overlay: click the stack icon in the rail (the badge counts cards waiting) or press Option+S. Esc closes it. New cards pulse the badge and never open the overlay on their own. The Overview section of the right bar keeps only a link to it.

When the files a proposal touches changed after it was made, the card says so, shows the current page instead of the outdated After picture, and offers Another version, Tweak and Discard. Apply is not offered.
