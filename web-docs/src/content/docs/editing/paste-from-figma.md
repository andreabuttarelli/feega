---
title: Paste from Figma
description: Copy layers in Figma and paste them into your page as code.
sidebar:
  order: 30
---

Select layers in Figma and press Cmd+C. In Feega, select an element on the page and press Cmd+V. The layers are written into your source right after the selected element.

## What you get

| Figma | Code |
|---|---|
| Frame, group, rectangle, ellipse | A `div` with its size, fill, corner radius, stroke, shadow and clipping |
| Auto layout | Flex, with direction, gap, padding, alignment and wrap |
| Layers without auto layout | Absolute positions inside a relative parent |
| Text | A `p` with font, size, weight, colour, line height, letter spacing and alignment |
| Vector | An inline `svg` with the vector's path, fill and stroke |

In a Tailwind project the styles are Tailwind classes. Otherwise each layer gets a class named after it, and the rules go into your global stylesheet.

Cmd+Z removes the paste, rules included.

## Not pasted yet

- Images and gradient fills
- Mixed styles inside one text layer: the whole text takes the layer's style
- Boolean operations
- Components, which are pasted as plain markup
