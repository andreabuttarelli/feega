---
title: Library
description: Insert sections, components and app screens from the Feega Library into your project.
sidebar:
  order: 5
---

The Library holds sections, components, app screens and pages. Free items are bundled with the extension: no network, no sign-in. Pro items are included in every Feega Cloud plan.

## Collections

A collection is a set of items that share one style. Every item belongs to one. The filter lists only collections that have items.

## Insert an item

1. Select an element in the preview.
2. Press **+** in the left bar header and choose **Library**.
3. The Library opens as a large dialog. Search, or filter by **Kind** (Sections, Components, App, Pages), **Collection**, **Plan** (All, Free, Pro) and **Preview** (Light or Dark).
4. Click a card to open its live preview: switch Desktop, Tablet or Mobile, type a width, toggle Light and Dark, or **Open full screen** in the browser.
5. Click **Insert** to place the item after the selection. Esc goes back to the grid, then closes the dialog.

The inserted item becomes the selection. One insert is one undo step.

## What gets written

| Project | Component folder | Import |
|---|---|---|
| SvelteKit | `src/lib/components/feega/` | `$lib/components/feega/Name.svelte` |
| Svelte (Vite) | `src/lib/components/feega/` | relative |
| React, Next.js | `src/components/feega/` | relative, named |
| Vue | `src/components/feega/` | relative |
| Nuxt | `components/feega/` | none, auto-imported as `FeegaName` |
| Astro | `src/components/feega/` | relative, in the frontmatter |

- The component file for your framework, plus its stylesheet on React.
- `tokens.css` once, imported from your global stylesheet. With no global stylesheet, the component imports it.
- The Google Fonts the item uses, once.
- The import and the usage at the drop point.

If a different file already has the item's name, the new one is suffixed (`Pricing2`). Inserting the same item again reuses the file. On Next.js, stateful items get `"use client"`.

## Pages

A page in the Library is a set of items in order, like Landing: navbar, hero, features, pricing, testimonials, FAQ, call to action and footer. Pages lists each page; click one to see it live.

To use one, create a page from the Pages list and pick it in **Start from**. Feega writes the route, then inserts every part as its own component file, exactly as **Insert** does, and renders them in order. A part whose file is already in the project is reused. A page with a Pro part is Pro: its Pro parts are fetched with your Feega account.

Pages are also listed at [feega.app/templates](https://www.feega.app/templates/pages) and in the desktop app's marketplace, with a live preview of the whole page.

## Pro items

Items marked **Included in Feega Cloud** are part of the Pro library. They preview live like free items, but their code is not bundled: **Insert** fetches it for your framework with your Feega account, then writes it exactly like a free item.

- Not signed in: Feega asks you to sign in, then you click **Insert** again.
- Signed in without a Feega Cloud plan: Feega says the item is included in Feega Cloud and offers **See pricing**.
- With a Feega Cloud plan: the item is inserted.

Everything else is free.
