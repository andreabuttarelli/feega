---
title: Layers
description: The element tree of your page.
sidebar:
  order: 7
---

The left bar has two sections: Pages on top and Layers below. Selecting a page opens it and Layers show that page. Drag the handle between them to resize, double-click it to reset. Each section scrolls on its own.

The Layers tree shows the element hierarchy of the page. Click a layer to select the element. Each layer has an icon for what it is: text, container, image or icon. Rows can be hidden or locked from the tree. Page and head elements cannot.

Double-click a layer to rename it, or select its row and press `F2`. `Enter` saves, `Esc` cancels. The name is written in your source as `data-name` on the element, and an empty name brings back the one Feega derives. Elements in a loop share one name. Component rows keep the name of their component. Your agent can rename layers too: ask it in the chat.

In the chat layout, open it with the **layers** button in the pill; **insert** sits beside it.

Drag a layer to reorder siblings. The change is a swap in your source.

Layers fills in as the app reports its structure. If it looks empty after the app opens, interact with the page or make an edit.

## Pages

The Pages section lists the routes of your app. Click a page to open it in the preview; the page you are on is highlighted. The first row, "Error page", opens a path that does not exist so you can edit your 404 page (`+error.svelte`, `not-found.tsx`, `404.astro`).

Feega reads the file-based routes of SvelteKit (`src/routes`), Next.js (`app/`, `pages/`), Astro (`src/pages`) and Nuxt (`pages/`). Pages is a tree like Components: routes are grouped by URL segment, with a folder icon for a segment that is not a page, a page icon for a static route and a repeat icon for a dynamic one. A segment that is also a page is both a row and a parent, and the open folders are remembered per project. The search field above the tree keeps the matching routes with their parents. Click a dynamic route such as `/blog/[slug]`, `[...rest]` or `[[lang]]` to open it with its first example. The address bar then shows the path with each parameter as a chip, such as `/blog/` and a `hello-world` chip: click the chip to pick another page. The menu lists the examples, then "Not found (404)", which uses a value that cannot exist (`feega-not-found`) and opens your not-found page for that route, then "Error page", then a "Type a slug…" field: type a value and press `Enter`, or click the dice button at the right end of the field and pick a ready value (slug, id, UUID, number or the not-found value). Click the rest of the address bar to type a full path or URL as in a browser. The **New page** button beside the search field opens a menu: **Blank / from library** creates a page, **Web page from URL** adds a page from another dev server. Examples come from five places, merged without repeats: routes you already visited in the preview that match the pattern, same-origin links found in the pages you load, values you type, your source, and your route generators. Feega reads the source as soon as Pages opens and again when files change: literal links (`href="/blog/hello"`, `goto('/blog/hello')`, Markdown links) and prerender lists (`entries` in SvelteKit, `generateStaticParams` in Next.js, `getStaticPaths` in Astro) that are literal or map over a list imported from a local file. Links in comments, in test, spec, story or fixture files, and placeholder values such as `/wiki/slug` or `/templates/a` are left out. Typed values are remembered per project. In SvelteKit and Astro projects, Feega then asks your dev server to run `entries` (including the ones in parent layouts) or `getStaticPaths`, one route at a time, for dynamic routes that still have fewer than ten examples. A list built by a function call or a database query fills in a moment later, and generated examples are listed first. This runs your project code, with a 5 second limit per route; a generator that fails is skipped. Turn it off with the `feegaInspect.routeGenerators` setting ("Run route generators to find examples"). Next.js and Nuxt projects, and apps that Feega attached to without the Feega dev plugin, only use the source pass. For other setups, such as a React Router config, Pages shows the routes you have visited in the preview.
