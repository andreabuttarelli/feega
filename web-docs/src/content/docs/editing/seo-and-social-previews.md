---
title: SEO and social previews
description: Edit the title, description and social image of a page, and see the search result and social card before you publish.
sidebar:
  order: 22
---

Every page has a SEO panel. It reads the page's metadata from your code and writes changes back to the same place, keeping the formatting of the file.

<video src="/videos/seo-and-social-previews.mp4" autoplay muted loop playsinline style="width:100%;max-width:540px;border-radius:12px"></video>

## Where it is

- Design mode: the page checks indicator in the address bar opens a list; **Edit page SEO** at the bottom of it shows Page SEO, with or without a selection.
- Social video: an og:video address, written as openGraph.videos, ogVideo or an og:video tag. The previews switch between Google, X, LinkedIn, Facebook, WhatsApp and iMessage, and Slack and Discord.
- CMS mode: the page form ends with a SEO section.
- Studio: the page form has the same SEO section. Changes save as a draft and go live when you publish. Picture upload is not available there yet, so the social image takes an address.

## Fields

| Field | What it sets |
|---|---|
| Title | The page title. Keep it near 60 characters |
| Description | The summary under the title in search results. Keep it near 155 characters |
| Social image | The picture shown when the page is shared. Upload one or type an address |
| Canonical address | The preferred address of the page. Developers only |
| Hide from search engines | Adds `noindex`. Developers only |

A counter under the title and the description turns orange when the text is longer than the limit. Below the fields, a search result and a social card update as you type.

## Where each framework keeps it

| Framework | Where Feega reads and writes |
|---|---|
| Next.js App Router | `export const metadata = { ... }` in `page`, with `openGraph.images`, `twitter.images`, `alternates.canonical` and `robots` |
| Next.js Pages Router | `<title>` and `<meta>` inside `next/head` |
| SvelteKit | `<svelte:head>` in `+page.svelte` |
| Astro | `<head>` of the page, or the `title`, `description` and `image` props of its layout component |
| Nuxt | `useSeoMeta`, `useHead` |
| Plain HTML, Vite | `<head>` of the `.html` file |

A missing tag is added in the usual place: the end of the existing metadata object or head, or a new one after the imports.

## Inherited values

When the page has no value of its own but its layout does, the field shows the layout's value with an Inherited badge. Editing it writes the value on the page and leaves the layout alone.

## Values that are not literals

A value computed in code, such as `generateMetadata` or `title={data.title}`, is shown locked with the reason. Feega never overwrites it. A Next.js client component cannot export metadata, so its fields are locked too.

## Translated metadata

If the value is a translation call, such as `{$_('home.title')}`, the field shows the text of the language you are viewing and edits that language's message file. See [Editing translations](/editing/translations/).

## Checks

The checks badge inside the address bar, next to the server dot, counts what can be improved on the open page and in the project. Its colour follows the worst finding, and click it to see the list, in three groups:

| Group | Checks |
|---|---|
| Errors | missing title, missing meta description, no `h1` |
| Warnings | title over 60 characters, description over 160, no share image, more than one `h1` |
| Suggestions | no share video; no `AGENTS.md` or `CLAUDE.md`, `DESIGN.md`, `LESSONS.md`, `CONTEXT.md`; no `llms.txt`, `robots.txt` or sitemap |

Fix opens Page SEO in the same popover, with **Page checks** to go back. Click outside or press Esc to close the list.
