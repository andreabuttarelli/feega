---
title: Design system
description: Every colour, font, text style, radius, spacing and shadow your app uses, and a way to change one everywhere.
sidebar:
  order: 14
---

The **Design** tab in the right bar lists what the whole app uses, grouped as Colours, Fonts, Text styles, Radii, Spacing and Shadows.

## What it reads

- **Tokens.** CSS custom properties in your stylesheets: Tailwind `@theme` entries such as `--color-brand`, `--radius-card`, `--font-display`, `--shadow-card`, `--spacing`, and colour variables in `:root`. Only the default (light) declaration of a token is listed.
- **Values in use.** Tailwind classes in `class` and `className` attributes, and declarations in `.css` files and `<style>` blocks. Inline `style` attributes are not read.

The same value written in different ways counts once: `#FF0000` and `bg-[#ff0000]` are one colour. A token counts every `var(--token)` and class that names it, such as `text-brand`.

Text styles are the size, weight and line height used together on one element, for example `text-xl font-semibold leading-7`.

## Where it is used

Each item shows how many places use it. Open an item to see the list of places as `file:line:column`. Click one to open it in the editor. The list shows the first 50 places; the count is the full one.

## Changing one everywhere

Open an item and type the new value.

- **A token.** **Save token** edits its definition once. Every place that uses it follows.
- **A value in use.** **Replace everywhere…** first lists every place that will change. **Replace everywhere** then writes them all, across files. Class names become arbitrary-value classes, for example `bg-[#ff0000]` becomes `bg-[#00ff00]`; stylesheet values are replaced in place. For a font stack, only the first family changes.
- **A text style.** Change size, weight or line height. Only the parts you change are rewritten.

The edit is one change in [Changes](/editing/undo-and-changes/), marked "design system". One undo restores every file. If a file changed after the list was built, nothing is written and you are asked to reopen the panel.
