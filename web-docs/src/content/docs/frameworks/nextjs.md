---
title: Next.js
description: What Feega supports in Next.js projects, and the limits.
sidebar:
  order: 3
---

## Supported

- Selection and all property sections, in the App Router and the Pages Router.
- Pages written in `.js`, `.jsx`, `.mjs` or `.tsx` files.
- Styling: CSS modules or Tailwind. See [CSS modules](/styling/css-modules/) and [Tailwind](/styling/tailwind/).

## Limits

- Text from props or constants is refused with a message.
- Class names built by an expression (`cn()`, `clsx()`, template strings) are not written.
- Layers may list framework wrapper nodes besides your own elements.
- Turbopack (`next dev --turbopack`) is not tagged: use the default webpack dev server.

## Free templates

Free sections and UI components to start from, in React: [Feega templates](https://www.feega.app/templates/react).
