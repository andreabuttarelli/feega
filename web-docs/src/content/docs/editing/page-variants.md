---
title: Page variants
description: Try alternative designs of a page next to the original, then keep one.
sidebar:
  order: 20
---

A page variant is a copy of a page you can edit freely. The real files stay untouched until you apply it.

## Create and switch

The layers button next to the page address shows Base, every variant and New variant. Pick New variant to start one from the page you are on. Switching reloads the preview with that variant.

While a variant is active the button turns orange and the bar says Editing Variant A: a copy, not the real file. Every edit you make in Design goes to the variant. Undo stays inside it.

## Compare

Flows lists each page that has variants as a row of live frames: the base first, then each variant, labelled. Click a label to open that variant in the editor.

## Apply or discard

Apply to the real files writes the variant into your code as one change. It shows in Changes and can be undone. If a file changed after the variant began, Feega refuses and names the file: discard the variant or redo it on the new page.

Discard this variant deletes it. Nothing else changes.

## Where variants live

In `.feega/variants/<name>/` in your project, ignored by Git. Each variant holds the full contents of the files it changes.

## Supported apps

Vite based apps: SvelteKit, Astro, React Router and plain Vite (React, Vue, Svelte). Next.js, Nuxt and other frameworks do not show the button yet.

A new variant reloads open previews the first time it changes a file. Images you add while editing a variant are written to the real project.

## With an agent

The Feega MCP server can create, list, write into, apply and discard variants: `feega_variant_create`, `feega_variant_list`, `feega_variant_write`, `feega_variant_apply`, `feega_variant_discard`.
