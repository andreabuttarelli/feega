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

## Save as a new page

Save as new page turns the active variant into a page of its own and leaves the original page as it is. The route defaults to the page route plus the variant name, like `/pricing-variant-a`, and you can change it before confirming. Feega refuses a route that already exists, and a file that changed after the variant began, the same as Apply.

It writes the new route with the framework's own files: `src/routes/<route>/+page.svelte` plus the `+page.ts` or `+page.server.ts` of the page in SvelteKit, `src/pages/<route>.astro` in Astro. Relative imports are rewritten for the new folder. Projects that declare routes in a router config are not supported yet: add the route there.

If the variant also changes components other than the page, Feega asks:

- **Copy changed components for this page** writes copies such as `HeaderVariantA.svelte` next to the originals and points the new page at them. The real components stay as they were.
- **Apply component changes everywhere** writes the changes into the real component files, so every page that uses them changes.

Files the new page does not import, such as a layout or a stylesheet, are always applied in place.

The whole save is one change: it shows in Changes and can be undone. The variant is then discarded and the preview opens the new page.

Discard this variant deletes it. Nothing else changes.

## Where variants live

In `.feega/variants/<name>/` in your project, ignored by Git. Each variant holds the full contents of the files it changes.

## Supported apps

Vite based apps: SvelteKit, Astro, React Router and plain Vite (React, Vue, Svelte). Next.js, Nuxt and other frameworks do not show the button yet.

A new variant reloads open previews the first time it changes a file. Images you add while editing a variant are written to the real project.

## With an agent

The Feega MCP server can create, list, write into, apply and discard variants: `feega_variant_create`, `feega_variant_list`, `feega_variant_write`, `feega_variant_apply`, `feega_variant_discard`. `feega_variant_to_page` saves a variant as a new page; it takes the variant `id`, an optional `route` and, when components changed, `shared` as `copy` (default) or `everywhere`.
