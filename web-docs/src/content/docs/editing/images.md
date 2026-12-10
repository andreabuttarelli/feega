---
title: Images
description: Pick an image file for a fill or replace an image element.
sidebar:
  order: 5
---

An image can be a fill layer or an `img` element.

- For a fill, add an image layer in Fill and pick a file with the image picker.
- For an `img`, the Object section sets how it fits its box.

Feega copies the picked file into your project and references it from the source, so the file is part of the diff.

## Replace an image element

Select an `img` or an image component and choose Replace next to src in Attributes. In Studio and the CMS form the same picker works for images written as plain paths.

Where Feega writes the file depends on how the source refers to the image:

| The source has | Feega writes the file | And changes |
|---|---|---|
| `import hero from './hero.jpg'` and `src={hero}` (Next.js `next/image`, Astro `astro:assets`, `@nuxt/image`, SvelteKit `enhanced:img`, a Vite asset import) | Next to the original, with a free name | The import path. A `?enhanced` query is kept |
| `import hero from '@/assets/hero.jpg'` or `$lib/...` | In the folder the alias points to, `src/` or `src/lib/` | The import path |
| A literal such as `src="/images/hero.jpg"` | In the public folder of the framework, under `images/` | The `src` |
| A `src` that comes from data or props | Not written | Nothing: edit it where the value is declared |

Feega never overwrites a file that exists. When the element has literal `width` and `height`, Feega keeps the width and recomputes the height from the new image so the shape does not stretch. An imported image keeps the sizes the bundler reads from the file. `alt` stays as it is.

Limits: PNG, JPG, GIF, WebP, AVIF and SVG up to 5 MB. An import from a package (`import logo from 'some-lib/logo.png'`) is refused. `new URL('./a.png', import.meta.url)` is not recognised.

