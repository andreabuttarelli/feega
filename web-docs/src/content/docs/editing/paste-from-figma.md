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
| Vector, pie and donut slices | An inline `svg` with the path, fill and stroke |
| Linear and radial gradient fills | A CSS gradient background, or an SVG gradient on a vector |
| Rotated layer | A CSS `rotate` |
| Component instance | The component's layers, with the instance's overrides |

In a Tailwind project the styles are Tailwind classes. Otherwise each layer gets a class named after it, and the rules go:

- in Svelte, Vue and Astro files, into the component's `<style>` block, which is added if missing
- in a plain HTML page, into a `<style>` block in its `<head>`
- in React and other JSX files, into your global stylesheet

Fonts fall back to `sans-serif`. If a font isn't loaded, Feega offers to load it from Google Fonts. The pasted frame keeps its Figma width, capped at its container's width.

Cmd+Z removes the paste, rules included.

## Not pasted yet

- Images, and angular or diamond gradients
- Mixed styles inside one text layer: the whole text takes the layer's style
- Boolean operations
- Components are expanded into plain markup, not reused
