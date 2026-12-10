---
title: Variants and motion
description: Switch the variants of a component instance and edit its animation timing from Properties.
sidebar:
  order: 13
---

Two sections of Properties write straight into your code.

<video src="/videos/variants-and-motion.mp4" autoplay muted loop playsinline style="width:100%;max-width:540px;border-radius:12px"></video>

## Variants

Select a component instance whose component declares variants. The Variants section lists one row per variant prop.

Feega reads the options from:

- `cva` and `tailwind-variants` (`tv`) configs, including `defaultVariants`.
- String union props in TypeScript, Svelte and Vue, for example `size?: 'sm' | 'md'`.

Short lists show as segments, longer ones as a select. The default is marked. The current value is the literal written on the instance.

Choosing a value writes the prop on that instance. Choosing the default removes the prop. Edit variant styles opens the `cva` or `tv` definition.

A row is locked when the instance sets the prop with an expression, or spreads props. Boolean variants and variants defined in another file are not listed.

## Motion

Select an element that uses Motion (`motion.*` or `m.*` from `motion/react` or `framer-motion`) or a CSS or Tailwind transition. The Motion section shows:

- Trigger: load, in view or hover. Motion only. It moves the `animate` target to `animate`, `whileInView` or `whileHover`. Moving to hover drops `initial`.
- Duration and delay in milliseconds.
- Easing presets: linear, ease in, ease out, ease in out, standard, expo out and expo in out.

Motion values are written into `transition={{ ... }}`. Tailwind transitions are written as `duration-*`, `delay-*` and `ease-*` classes.

Only literals are editable. Values that come from an expression, and spring transitions, are locked with a hint.

Replay reloads the preview for load and in view, and triggers hover for hover and CSS transitions.
