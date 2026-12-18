---
title: Page variants
description: Try alternative designs of a page next to the original, then keep one.
sidebar:
  order: 20
---

A page variant is a copy of a page you can edit freely. The real files stay untouched until you apply it.

## Create and switch

The more button (three dots) next to the page address opens a menu. Its Variants entry shows Base, every variant and New variant. Pick New variant to start one from the page you are on. Switching reloads the preview with that variant.

While a variant is active the more button turns orange and the bar says Editing Variant A: a copy, not the real file. Every edit you make in Design goes to the variant. Undo stays inside it.

## Compare

Flows lists each page that has variants as a row of live frames: the base first, then each variant, labelled. Click a label to open that variant in the editor.

## Apply or discard

Apply to the real files writes the variant into your code as one change. It shows in Changes and can be undone. If a file changed after the variant began, Feega refuses and names the file: discard the variant or redo it on the new page.

Discard this variant deletes it. Nothing else changes. On a shared variant Feega first asks Discard for everyone?, because the deletion reaches your team through Git.

## Save as a new page

Save as new page turns the active variant into a page of its own and leaves the original page as it is. The route defaults to the page route plus the variant name, like `/pricing-variant-a`, and you can change it before confirming. Feega refuses a route that already exists, and a file that changed after the variant began, the same as Apply.

It writes the new route the way the framework does it:

| Project | The new page is written to | How the route is registered |
|---|---|---|
| SvelteKit | `src/routes/<route>/+page.svelte`, plus the page's `+page.ts` or `+page.server.ts` | by the folder |
| Astro | `src/pages/<route>.astro` | by the file |
| Next.js app router | `app/<route>/page.tsx` (or `src/app`), plus the `layout`, `template`, `loading`, `error` and `not-found` files beside the page | by the folder |
| Next.js pages router | `pages/<route>.tsx` (or `src/pages`) | by the file |
| Nuxt | `pages/<route>.vue` (or `app/pages`) | by the file |
| Gatsby | `src/pages/<route>.js` | by the file |
| Remix and React Router file routes | `app/routes/<flat>.tsx`, like `blog-b.$slug.tsx` | by the file name |
| React Router with a config | a copy of the page component next to the original | a sibling `route(...)` call in `app/routes.ts` |
| Vite apps with react-router or vue-router | a copy of the page component next to the original | a sibling entry next to the one that renders the page, in `createBrowserRouter`, `<Routes>`, `routes: [...]` or any route array |

Route groups like `(marketing)` are kept. Relative imports are rewritten for the new location.

When the route is declared in code, Feega finds the entry that renders the page and adds a new one beside it with the new path and the copied component, under the same parent. The edit leaves the rest of the file as it was. If the file does not parse, or the new path would not sit under the same parent, Feega refuses and writes nothing.

### Dynamic pages

A variant of `/blog/primo-post`, served by `/blog/[slug]`, saves in one of two ways:

- **A new dynamic route with the same params** writes `/blog-variant-a/[slug]` and copies the loaders with it (`+page.ts`, `getStaticPaths`, `generateStaticParams`). The route keeps every param, written in the framework's syntax: `[slug]`, `[...rest]`, `[[opt]]`, `$slug`, `:slug`.
- **A static page for the current value** writes `/blog/primo-post-variant-a` and puts the value where the page reads the param, like `$page.params.slug`, `params.slug`, `await params` or `Astro.params`. It is offered only for plain params like `[slug]`, and only when every use of a param can be rewritten. A page that passes `params` on, lists its own paths with `getStaticPaths` or `generateStaticParams`, or imports a file that reads the route gets the first choice only.

If the variant also changes components other than the page, Feega asks:

- **Copy changed components for this page** writes copies such as `HeaderVariantA.svelte` next to the originals and points the new page at them. The real components stay as they were.
- **Apply component changes everywhere** writes the changes into the real component files, so every page that uses them changes.

Files the new page does not import, such as a layout or a stylesheet, are always applied in place.

The whole save is one change: it shows in Changes and can be undone. The variant is then discarded and the preview opens the new page.

## Share with your team

A new variant is only on your machine. Open Variants in the more menu and pick Share with team next to a variant. The row then reads Shared and shows a small people icon, here and in Flows. Pick it again to take the variant back.

While a variant is active the bottom bar says shared or only you.

Feega never commits for you. A shared variant is a folder like any other: it appears in Changes, you commit and push it, and teammates see it in their Variants menu a moment after they pull. A variant an agent creates appears the same way, without a reload.

## Where variants live

In `.feega/variants/<name>/` in your project. Each variant holds the full contents of the files it changes. `.feega/variants/.gitignore` lists the variants that are not shared, one per line, and Feega rewrites it whenever you share or unshare. Projects that still have the old file ignoring everything are updated the first time the variants load.

## Supported apps

Vite based apps: SvelteKit, Astro, React Router and plain Vite (React, Vue, Svelte), and Next.js with the app router or the pages router. Nuxt, Gatsby, Angular and other frameworks do not show the button yet. The agent tool `feega_variant to_page` already saves a variant as a page in Next.js, Nuxt, Gatsby and Remix projects.

Saving as a page is not available for Angular routes, for Nuxt 2 style `_slug` pages, for Remix routes kept in folders (`app/routes/blog/route.tsx`), or for routes that only a custom `flatRoutes` option or a router plugin produces.

In a Next.js app each variant runs its own `next dev` server on a copy of your source, kept in `.feega/preview/<name>/` and deleted when the variant goes away or the editor closes. The first preview takes a few seconds to start and each running server uses its own memory, so Feega keeps at most three variant previews alive at once, the active one first. Compare shows the others when you switch to them.

A new variant reloads open previews the first time it changes a file. Images you add while editing a variant are written to the real project.

## With an agent

The Feega MCP server can create, list, share, write into, apply and discard variants: `feega_variant create`, `feega_variant list`, `feega_variant share`, `feega_variant write`, `feega_variant apply`, `feega_variant discard`. `feega_variant create` takes `shared`, and `feega_variant list` returns it for each variant.

`feega_variant to_page` saves a variant as a new page; it takes the variant `id`, an optional `route` and, when components changed, `components` as `copy` (default) or `everywhere`. For a dynamic page, `dynamic` is `route` (default) for a new dynamic route with the same params, or `value` for a static page for the variant's current value.
