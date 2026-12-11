---
title: Markdown collections
description: Edit blog posts and other Markdown or MDX files as collections in CMS mode and in Studio, with typed fields, a visual body editor, new posts and drafts.
sidebar:
  order: 18
---

A collection is a folder of Markdown or MDX files, one file per entry: blog posts, changelog notes, docs. Feega finds them in your project and lists them under Collections in the CMS sidebar, below Pages. In Studio they appear in the same place.

<video src="/videos/markdown-collections.mp4" autoplay muted loop playsinline style="width:100%;max-width:540px;border-radius:12px"></video>

## What Feega finds

| Tool | Where it looks | Fields come from |
|---|---|---|
| Astro content collections | `src/content.config.ts` or `src/content/config.ts` (glob loaders and the legacy `content/` folder) | the zod schema |
| Contentlayer | `contentlayer.config.ts` | the document type fields |
| Velite | `velite.config.ts` | the collection schema |
| Nuxt Content | each folder of `content/` in a project that uses `@nuxt/content`, plus `content.config.ts` | the schema, else the files |
| Plain folders | a folder such as `posts/` or `blog/` with Markdown files that have front matter, and `+page.md` routes (mdsvex) | the front matter of the files |

Without a schema, Feega reads the front matter across the files: dates, true and false, numbers, lists and images are recognised, everything else is text. A tool that declares a collection owns its folder; the plain rule never claims it twice.

Folders that differ only in a language segment, such as `wiki/en/guides` and `wiki/it/guides`, are one collection. A language switch in the collection view picks which entries to list, and New post creates the file in the chosen language. The sidebar counts the first language, English when it is there.

## The collection view

Click a collection. It lists every entry with title, slug, date and a Draft badge. Search narrows the list and the sort menu orders by newest, oldest or title. Click an entry to open it.

## The entry editor

The top holds the front matter as fields: text, long text, date, number, switch, choice, tags, image and lists of objects. A choice lists the values of the enum. A list such as `sources` with `title` and `url` on each item shows one row per item with an input per key, and buttons to add, move and remove rows. Rows you do not touch are written back exactly as they were. An image path starting with `/` is read from the project's `static/` or `public/` folder. The body is a visual editor: headings, bold, italic, inline code, links, lists, quotes, code blocks and images. An image is uploaded through the same path as the images of a page, or set by address.

MDX is kept safe. Imports, components, tables, HTML and comments show as locked blocks with a lock icon. You can move or delete them, but never change them, and they are written back exactly as they were. The front matter order and format stay as they were, and only the lines you change are rewritten.

When Feega knows the route of the entries (for example `src/pages/blog/[...slug].astro`), the panel button at the top right shows the live page next to the editor.

## New post, delete and draft

New post asks for a title. The file name comes from the title, in the folder of the collection, with the extension the collection already uses. The front matter starts from the schema: the title, today's date, required fields with their defaults, and `draft: true` when the schema has a draft field.

Delete asks for confirmation. The Draft switch appears when the schema or the file has `draft`, or `published`.

## In CMS mode and in Studio

In CMS mode in the editor, changes are written to the files as you type, like the rest of the project. In Studio they are saved as drafts and committed to the repository when you press Publish, together with the text changes of the pages: edits, new posts and deletes land in one commit. Scheduling covers page text only.
