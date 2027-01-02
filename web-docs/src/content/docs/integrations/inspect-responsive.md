---
title: Responsive editing in Feega Inspect
description: Edit a design at one breakpoint of your running web app; Feega Inspect writes a prefixed Tailwind class or a media query rule.
sidebar:
  order: 4
---

Feega Inspect reads your project's breakpoints, maps the preview width to one of them and writes
each edit to that breakpoint only.

## Where the breakpoints come from

In this order:

1. Tailwind v4: `--breakpoint-*` variables in `@theme`, added to the defaults. `--breakpoint-*:
   initial;` drops the defaults.
2. Tailwind v3: `theme.screens` in `tailwind.config`, which replaces the defaults, or
   `theme.extend.screens`, which adds to them. Only `px` and `rem` values are read.
3. Media queries with `min-width` or `max-width` found in the project's `.css` files. Each width
   is a breakpoint named after it (`768px`).
4. Tailwind's defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536.

A project whose media queries are mostly `max-width` is desktop-first: its breakpoints mean
"this width and below". Every other project is mobile-first: "this width and above".

## Canvas or Single

The page view has two modes, switched with the two icons in the top bar. **Canvas** (two boxes)
shows the device frames side by side. **Single** (one box) shows the page alone, with no canvas:
it opens at full size, filling the space left by the bars at 100% scale, and the page scrolls by
itself. Pick another device from the same menu Play mode uses, next to the switch, and the page
shows cropped and centred exactly as in Play; choose Full to fill the panel again. In Single the
Talk and Ask bar docks to the bottom edge, as wide as the page view, so nothing covers the
end of the page; Canvas keeps the floating pill. Selecting, Properties and edits
work the same in both modes. Feega remembers the mode and the device for each project, and Single
and Play share the device.

## Page height

While you are on a page in Canvas, the **More** menu (the three dots in the bottom bar) has a
**Page height** choice. Feega remembers it for each project.

- **Full page**: the default. Each card is as tall as its whole page.
- **Classic**: desktop and XL cards are 16:9, tablets 3:4, phones 9:16.
- **Device screen**: the height of the device, for example 1440 × 900 on desktop. Recommended.

With a fixed size the card is clipped for real: the page is laid out at that height, so `vh`
units and media queries see it, and it scrolls inside the card. Selection, drops, comments, zoom
and undo keep working after you scroll. A page that fills the screen, like a game, looks as it
does in a browser window.

In Full page, when the cards are tall enough to use a lot of memory, Feega says so once and
offers **Use fixed size** (Device screen). Close the notice to keep full height.

## Choose where an edit lands

The badge at the top of Properties shows where the next edit is written, for example
`editing: md ≥ 768px`. Click it to choose:

- **Follow the preview**: on the page canvas the scope follows the frame of the selection, and
  the badge names the device. A Desktop frame (1440) writes the base value, for all sizes. A
  Tablet frame writes only between its breakpoint and the next one up, for example
  `editing: Tablet · 768–1023px` (`md:max-lg:` in Tailwind, `@media (min-width: 768px) and
  (max-width: 1023px)` in CSS). A Phone frame writes only below the tablet breakpoint, for
  example `editing: Phone · <768px` (`max-md:`, `@media (max-width: 767px)`). A frame as wide as
  the first breakpoint above Desktop writes only from there up, `editing: XL · ≥1536px`.
  Selecting in another frame switches the scope, so a Tablet, Phone or XL edit never changes
  another device. Outside the page canvas it is: the breakpoint that matches the preview width. Pick a size in the
  device menu, or drag the frame edge, and the badge follows. Below the smallest breakpoint the
  edit is written as the base value. On the **Full** size the preview is not a device, so an edit
  keeps going to the breakpoint where the value already applies, and the badge reads
  `editing: auto`.
- **All sizes**: the base value, whatever the preview width.
- A breakpoint by name.

## What is written

| Project | Breakpoint | All sizes |
|---|---|---|
| Tailwind | `md:p-5` (desktop-first: `max-md:p-5`) | `p-5` |
| CSS in `.svelte`, `.vue`, CSS modules, stylesheets | `@media (min-width: 768px) { .hero { padding: 20px } }` (desktop-first: `max-width`) | `.hero { padding: 20px }` |

Editing a breakpoint again updates its own class or rule and leaves the others. A state such as
Hover combines with it: `md:hover:bg-red-500`. A file with no stylesheet (inline `style` only)
cannot hold a breakpoint rule and the edit is refused with the reason.

## Overrides

A small blue dot next to a property label means the value on the frame you are editing comes from
an override, not from the base: a Tailwind prefix such as `max-md:` or a media query rule in the
component's stylesheet. Hover it to read `Override for Tablet`. Click the dot to remove the
override. The property goes back to the base value.

On the Desktop frame a hollow dot marks a property that is overridden on another device. Hover it
to read `Overridden on Phone`.

## Different text per device

Double-click a text in the Desktop frame and the new text applies to every device. Double-click in
a Tablet, Phone or XL frame and the new text applies to that device only. Feega Inspect writes
sibling spans inside the element, each shown on its own range:

```html
<h1><span class="max-md:hidden">Plan your launch</span><span class="hidden max-md:inline">Plan fast</span></h1>
```

In a project with a stylesheet it writes classes such as `title-base` and `title-phone` and the
matching media queries in the component's `<style>` block. Editing a device again updates its own
span. Editing on Desktop changes the base text and keeps the other devices. A device text that
becomes equal to the base text is removed. The right bar shows a blue dot next to **Text** on a
frame that has its own text; click it to go back to the base text.

The text must be plain text in the source. Text that comes from an expression, a translation or
a component prop is not split. CSS-based device text needs a `.svelte`, `.vue` or `.astro` file
with a `<style>` block.

## Hidden layers

A layer whose element has `display: none` at the current preview width shows a crossed-eye icon
in the Layers panel.

## Not covered yet

Overrides in global stylesheets and CSS modules are not marked with a dot, and container queries are not read.
