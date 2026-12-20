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

## Where they live

Proposals are JSON files in `.feega/proposals/` in your project. Accepted and discarded ones stay there as a record.

## Offer one from an agent

An agent that made a variant with `feega_variant create` and `feega_variant write` offers it with `feega_proposal create`: the variant id, its own name and one line. `feega_proposal list` shows every proposal and its state: ready, accepted, discarded or failed.

Agents can also wake on their own and leave a proposal without being asked: see [Proactive agents](/editing/proactive-agents/).
