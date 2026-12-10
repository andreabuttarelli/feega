---
title: Astro
description: What Feega supports in Astro 5 and 7 projects.
sidebar:
  order: 7
---

## Supported

- Astro 5 and Astro 7. Select, text and structure edits are verified on both. Astro 6 is untested.
- Feega reads the page with the compiler Astro ships: `@astrojs/compiler` in Astro 5, `@astrojs/compiler-rs` in Astro 7.
- Edits are written to the `.astro` file. Style edits go to the page's style block.

## Limits

- Feega must start the dev server. Attaching to an Astro server you already started does not map elements to source.

- When the page has no source info, the editor shows a notice and the terminal prints one line, naming the framework.

## Free templates

Free sections and UI components to start from, in Astro: [Feega templates](https://www.feega.app/templates/astro).
