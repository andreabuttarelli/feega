---
title: Inbox
description: Every request from your agents in one place. Read it, approve it or reply, before anything touches your files or leaves your computer.
sidebar:
  order: 22
---

The Inbox holds what your agents need from you. Open it from **Inbox** at the top of the sidebar, where the number counts what waits, or press Option+S. Esc closes it. A new request changes the number and never opens the Inbox on its own.

In the Mac app the Inbox shows the requests of every project open on the computer. A closed project shows its requests when you open it again.

Signed in with the same account on more than one computer, every computer shows one Inbox with the requests of all of them, and the name of the computer next to each. Answer from any of them: the answer goes to the computer that asked. If that computer is off, its last requests stay in the list and your answer goes out when it is back with the project open. If a computer has too many long requests to send, the others count them all and say how many are left to read there. Page previews and email drafts show in full only on the computer that made them; **Open chat** opens the chat from there.

Chat agents do not write UI files (`.svelte`, `.vue`, `.astro`, `.tsx`, `.jsx`, `.css`, `.scss`, `.html`) straight to your source. Their edits become a [proposal](/editing/proposals/), one per turn, and land here. Other files, and everything you edit by hand, are written directly.

## Read a request

Requests are on the left, newest first. Pick one to read it on the right:

- **Page change:** what changes, with the page before and after.
- **Problem:** what broke and a suggested fix.
- **Finished run:** the summary, the pages and how many files it changed.
- **Message to send:** to, subject and text. Nothing is sent until you say yes.
- **Question:** what an agent asks, with the answers it suggests.

Equal requests are grouped and decided together.

## Answer it

- **The first button** does what its label says. A yes that leaves your computer, such as sending an email, asks once more.
- **Later** moves the request to the end and out of the count, on every device.
- **Reject** discards it.
- **Reply** sends what you write to the agent's chat. Enter sends, Shift+Enter starts a new line.
- **Open chat** opens the chat the request came from.

**Undo** takes back the last decision for real: an accepted change puts the files back, a rejected one comes back as ready. What cannot be undone, such as a sent message, has no Undo. If a yes fails, the request stays with the reason.

## Questions from an agent

An agent can post a request with `feega_inbox_post`: a title, a short Markdown text and one to three answers. The answer you press, or the reply you write, goes back to its chat as your message. **Dismiss** removes the request without answering.

## On the phone

**Inbox** sits above your chats in the Feega phone app, with the number of requests that wait. Tap a request to read it, then use the same buttons or reply.

Your computers and your phone show the same list, and a change on one appears on the other at once. If the computer is asleep, the phone keeps showing its last requests. An answer you give there goes out when the computer is back. A request made while the computer could not reach the phone appears when they connect again, and an agent in the cloud can be reached only while its machine is awake.

Tap the bell in the Inbox to allow notices. The app icon then shows how many requests wait, and if you leave some open the phone reminds you after 30 minutes. A decision made while the app is closed does not notify you yet.

## What the agent knows

Each chat turn tells the agent which requests still wait for you, with their id, title and page, so it does not offer them again or assume they are applied. After you decide, the next turn says so. `feega_variant` `proposal_list` reports the same list.

Agent runs that finished work in their own worktree appear in the Inbox too. Yes merges the run into your checkout, Reject removes its worktree and branch.

When the project has a GitHub remote and `gh` is signed in, a finished run opens a pull request into your current branch, with the summary and the files as its description. Yes squash-merges it, pulls your branch and removes the worktree.

## Don't suggest this again

On a request, **Don't suggest again** tells every Feega agent to stop proposing that idea in this project. Saying the same in chat does it too. The list is in the agent's settings, where you can remove a line. It is kept in `.feega/never-again.json`.

## Project goals

Each project keeps a short list of goals, short term and long term, under **goals and memory** in the Feega menu, and in an agent's settings. The list is read-only: ask an agent in chat to add, reword or close one, then say yes in the Inbox. Every chat and every agent that starts on its own reads them.

An agent never changes the list itself: it proposes to add, change or close a goal in the Inbox, and nothing is written until you say yes. A goal can come with the apps it needs, a view and a routine, shown in the request with how often it runs, its model and whether that model is included or metered. You connect the apps yourself. A yes adds the view and the routine, switched on; each run still asks you first. Reply to ask for another model.

Work an agent starts on its own names the goal it serves; without one it is not proposed, except serious bugs and security risks. What you ask in chat is done as before. A declined goal proposal is not suggested again. A goal untouched for 60 days comes back as **Still valid?**; no leaves it as it is. The list is kept in `.feega/goals.json`.
