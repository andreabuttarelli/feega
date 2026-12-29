---
title: Bring in a design with Feego
description: Hand a Figma, Penpot or Pencil file to Feego, read its plan of pages, boards, components and tokens, and say what to change before anything is written.
sidebar:
  order: 3
---

Feego reads your design file and your project, then proposes where each thing goes. Boards come first, because they leave your app's code untouched. A new page, an update of a page, a component or tokens come second, when you ask or the project gives a clear reason. It can add to a board you already have or start a new one.

## Hand it over

1. Click **Pencil**, **Figma** or **Penpot** under **bring in a design**.
2. For Pencil, pick a `.pen` file of your project, or choose one from your computer. For Figma and Penpot, give the file link.
3. Click **Hand to Feego**. **Review it myself** keeps the review you go through yourself, for Figma and Penpot.
4. Read Feego's proposal. Say ok, say what to change in your own words, or ask for something as a real page.
5. Feego writes nothing before your ok, then applies it once.

Boards need only your ok in the chat. Before anything is written into your app, or added to a board you already have, Feega lists the files and asks once. **Undo** or the **Changes** list reverts the whole import at once.

After an import into your app, Feego stops with a short summary. If it wants to change those files again in the same turn, Feega asks you first.

A file that is too big is not read, and Feega says so.

## Pencil files

Feega reads `.pen` files saved as plain JSON. An encrypted or damaged file is not read, and Feega says so.

| Pencil | Project |
| --- | --- |
| Frame | A page, a board or a component, as you agree with Feego |
| Reusable component | A component |
| Variable | A token, with its values per theme |
| Image fill | A file of your project |
| Lucide icon | Inline SVG |

Shaders, mesh gradients and scripts are left out, and Feega says how many.

Feega is not affiliated with Figma, Penpot or Pencil.

## Ask your agent

Agents connected to `npx feega` use the `feega_designs` tools on all three sources: the outline of a file, the tree of one item, its components and tokens, and one write for what you agreed. Pictures of an item come from Figma only.
