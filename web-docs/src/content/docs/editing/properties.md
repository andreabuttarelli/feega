---
title: Properties
description: The sections of the right bar and what they edit.
sidebar:
  order: 2
---

The right bar shows the sections that make sense for the selected element. A text element gets Typography first. A container gets Auto layout. An image gets Object. An icon gets Icon. Page and head elements are not edited.

| Section | What it edits |
|---|---|
| Size | Width and height, with min and max. For icons, width and height can be linked. |
| Spacing | Padding and margin. |
| Auto layout | Display, direction, gap, alignment, wrap. Grid has its own section. |
| Typography | Font, weight, size, line height, letter spacing, alignment, decoration, colour. See [Text](/editing/text/). |
| Fill | Colour layers, gradients, images. See [Fills and gradients](/editing/fills-and-gradients/). |
| Radius | Corner radius. |
| Border | Width, style and colour. |
| Effects | Shadows (several), opacity. |
| Position | Position, offsets, z-index. See [Position](/editing/position/). |
| Object | How an image or video fits its box. |
| Icon | Swap or search an icon. |
| Stroke, Filters, Transform, Transition, Cursor | Finishing properties. |

Number fields can be dragged to scrub the value, or typed. A reset button clears a value you set. Inherited values are marked with where they come from.

Every change is written to your source in the project's [styling system](/styling/tailwind/).

## Editing several elements

Select several elements and the panel shows the properties they have in common: Typography (font, weight, size, line height, letter spacing, alignment, colour), Spacing (padding and margin) and Fill (background colour).

- A field whose value differs across the selection shows "Mixed". Typing a value, or picking a font, weight, alignment or colour, sets it on every selected element.
- Each element is written the way its project is styled: a Tailwind class or a CSS rule. Elements in several files are written together.
- The whole edit is one change in [Changes](/editing/undo-and-changes/): one undo restores every element.
- If one element cannot be written, nothing is written and the reason is shown.
- "Save as variable" is not offered for several elements.
