---
title: Proposals
description: Finished work from your agents, waiting as a page variant you accept or discard.
sidebar:
  order: 21
---

A proposal is an agent's finished work on one page, kept as a [page variant](/editing/page-variants/). Nothing reaches your files, and nothing is committed to your branch, until you accept.

## The inbox

When a proposal is ready, a Proposals (N) entry appears in the more menu (three dots) next to the page address. With nothing ready the entry is not there.

Each row shows one line about the change, the agent that made it and the page. Three actions:

- **Open** shows the variant in the editor, on its page.
- **Accept** applies the variant to the real files as one change. It shows in Changes and can be undone. If a file changed after the variant began, Feega refuses and names the file.
- **Discard** deletes the variant.

In Flows, a dot next to a page name means a proposal is ready for it.

## See it before you decide

In the chat layout, open the proposal from the stack count above the chat and choose **see before and after**. Your page and the proposal open next to each other, at the same width and the same scroll. Accept or close the proposal from there. The view is described in [Before and after](/editing/undo-and-changes/#before-and-after).

## Keep only part of it

On the proposal card, **choose changes** lists each change with its title, the agent, and the lines removed and added. **Keep** or **Remove** each one, then **Apply N of M**. Changes that need each other, such as a declaration and its use or an opening and closing tag, are kept or removed together. **Comment** on a change and **Ask** takes your notes to the agent's chat, leaving the proposal waiting. Undo brings back the whole proposal. Feega reads dependencies from the code, so check the page after a partial apply.

## Where they live

Proposals are JSON files in `.feega/proposals/` in your project. Accepted and discarded ones stay there as a record.

## Offer one from an agent

An agent that made a variant with `feega_variant create` and `feega_variant write` offers it with `feega_proposal create`: the variant id, its own name and one line. It can pass `changes` (file, line in the variant file, title) to name each change; without them the file and line are used. It can add a `brief`: what it asks, what happens on yes, the consequences and Markdown details. The phone app shows the brief on the card. `feega_proposal list` shows every proposal and its state: ready, accepted, discarded or failed.

Agents can also wake on their own and leave a proposal without being asked: see [Proactive agents](/editing/proactive-agents/).

## Undo a decision

After Accept or Reject, the Inbox lets you undo it. Undo of Accept puts the files back as they were, only if nobody changed them since. If a file moved, Feega names it and changes nothing. Undo of Discard brings the variant back. Both return the proposal to ready.

## Review on your phone

In the Feega phone app, the changes an agent proposed stand at the end of its chat. When one request gave several directions, they share a card and you pick one by name.

- Tap the pictures to open before and after full screen. Drag to wipe between the two, or use the button at the top right to see them side by side.
- **Apply changes** writes the files on your computer, the cross discards. The card says so only when your computer has answered. If it refuses, the reason stays on the card and you can try again.
- **Undo** takes back the last decision, with the same limits as on the computer.

Tap Feego in the message bar to open **Versions**, the checkpoints of the project, and go back to one. Going back asks first and can be undone. **Comments**, in the same menu, shows the comments of a shared project and lets you answer them. Update Feega on the computer too: an older one refuses undo, versions and comments.

## Messages to approve

An agent can write an email for you with `feega_outbox prepare`: a title in plain words, the recipient, the subject and the text. Nothing is sent. The message waits in `.feega/outbox/` and shows in the [Inbox](/editing/review-deck/). It goes out through your connected Gmail only when you say yes, and once: if the app closes in the middle, the message is marked as unknown and Feega never sends it again on its own. The agent cannot send it.
