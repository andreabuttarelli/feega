---
title: Design system
description: Every colour, font, size, radius, spacing and shadow your app uses, and a way to change one everywhere.
sidebar:
  order: 14
---

The **Tokens** tab in the left bar, after Layers, Pages and Components, lists what the whole app uses, grouped as Colours, Fonts, Text styles, Font sizes, Radii, Spacing, Shadows and Other.

## What it reads

- **Tokens.** CSS custom properties in your stylesheets: Tailwind `@theme` entries such as `--color-brand`, `--radius-card`, `--font-display`, `--shadow-card`, `--spacing`, `--text-lead`, and colour variables in `:root`. A variable of no known kind is listed under Other. A token is listed once, with the value it has in the theme you are previewing.
- **Values in use.** Tailwind classes in `class` and `className` attributes, and declarations in `.css` files and `<style>` blocks. Inline `style` attributes are not read.

The same value written in different ways counts once: `#FF0000` and `bg-[#ff0000]` are one colour. A token counts every `var(--token)` and class that names it, such as `text-brand`.

Text styles are the size, weight and line height used together on one element, for example `text-xl font-semibold leading-7`.

## Where it is used

Each item shows how many places use it. Open an item to see the list of places as `file:line:column`. Click one to open it in the editor. The list shows the first 50 places; the count is the full one.

## Changing one everywhere

- **A token.** Click it. A panel opens with the control for its kind, the same one the Style tab uses: the colour picker for colours, the font list for fonts (a Google font is loaded with it), a number and unit field for font sizes, radii and spacing, the shadow editor for shadows, and a text field for anything else or any value the control cannot read, such as `calc()` or `var()`. The page previews the change while you drag or type, and the token is rewritten once where it is defined. Every place that uses it follows. Escape closes the panel without saving.
- **A value in use.** Open the item and type the new value. **Replace everywhere…** first lists every place that will change. **Replace everywhere** then writes them all, across files. Class names become arbitrary-value classes, for example `bg-[#ff0000]` becomes `bg-[#00ff00]`; stylesheet values are replaced in place. For a font stack, only the first family changes.
- **A text style.** Change size, weight or line height. Only the parts you change are rewritten.

## Themes

When the project has light and dark (or other) themes, editing a token changes the value it has in the theme you are previewing, for example the `.dark` block. If that theme does not redeclare the token, the base value changes.

The edit is one change in [Changes](/editing/undo-and-changes/), marked "design system". One undo restores every file. If a file changed after the list was built, nothing is written and you are asked to reopen the panel.

## Unlinked colours

When a colour style exists, every use of the same value should reference it. Each swatch shows an **N unlinked** badge, and the page shows the total, for example "12 unlinked colours". Open the badge to list the places as `file:line`, with the literal and the reference that would replace it.

Every `file:line` on this page is a link: click it to open that line in your code editor. In VS Code and Cursor the file opens next to the Feega panel. With `npx feega` and the desktop app it opens in VS Code through the `code` command, then in `$VISUAL` or `$EDITOR`, then through the `vscode://` link.

- **Link** replaces one literal with the reference in that file's syntax: `var(--white)` in CSS, style blocks, inline styles, JSX style objects and inline SVG attributes, and the utility in Tailwind classes (`bg-[#fff]` becomes `bg-white` for a theme colour, or `bg-[var(--white)]` for a plain variable).
- **Link all** links every place of the swatch. It is one change in [Changes](/editing/undo-and-changes/), so one undo restores it.
- **Exception** keeps one place raw on purpose. Exceptions are saved in `.feega/design.json` under `driftExceptions`, matched by file, line text and literal. Adding one is a change in [Changes](/editing/undo-and-changes/) and can be undone.
- **Show exceptions** appears under the list when the swatch has any. Each exception has a **Restore** that puts the place back in the unlinked list. Restoring is a change too, so it can be undone. A swatch whose every place is an exception shows an **N excepted** badge, so it stays reachable.

Literals count when they are equal, or within a barely visible difference (OKLab distance below 2), to a colour style: hex, rgb, hsl, oklch and named colours, and each stop of a gradient. A translucent colour such as `rgba(255,255,255,.5)` is a different value from white, unless a style with that alpha exists. SVG files are not read; inline SVG is.

## Unlinked text styles

Text with a hand-written font size, together with weight, line height or letter spacing, that equals or nearly equals a text style the project has (a theme token such as `--text-lg` or a Tailwind preset) shows an **N unlinked** badge on that style in the Typography preview. **Link** and **Link all** replace the size with `var(--text-lg)` in CSS and inline styles, or with `text-lg` in a class list. The same combination written by hand three or more times appears under **Repeated one-offs**; **Create text style** sends a precise request to your agent.

## Typography

The Typography section previews every text style: rules for headings, body and captions, theme font sizes and families, and Tailwind class combinations. Each row renders a sample in that style with its family, weight, size, line height and tracking. **Loaded fonts** shows each family with a weight ramp from the faces the running page loaded.

## Components

The Components section lists every component of the project as a card with a preview, its name and how many places use it, grouped by folder. The preview is the real component rendered alone, captured one at a time as the card scrolls into view and cached in `.feega/cache` until the file changes. A component with select or toggle props has the same variants as the Variants grid in Focus (at most 24), and its card becomes a carousel: chevrons on hover, the left and right arrow keys while the card has focus, and dots under the preview (a count such as 3/12 when there are many) switch between the default and each variant. A variant is rendered the first time you reach it. A component that cannot render alone shows its initial. The app root and config files are not listed. Click a card to open it in [Focus](/editing/focus/), the same as from the Components tab.

## Spacing, radius, height and shadow

**Off the scale** lists values written by hand next to a step of your scale: `padding: 17px` where the scale has `16px`, `rounded-[8px]` where `rounded` is 8px. Each step has **Link**, **Link all** and **Exception**, like colours. The scale is your `--spacing`, `--radius`, `--height` and `--shadow` variables, plus Tailwind's steps in class lists. Values more than 2px from every step are left alone. Hand edits only warn, in Checks.

## Design check after each agent turn

When an agent in the Feega chat finishes, Feega measures what that turn added: raw colours, hand-set text, off-scale values, detached buttons and variants a component does not have. The agent gets the list once and fixes each item or says why it wants it. On a proposal, what it kept stays with its reason, and **Use design values** changes it anyway. Agents working in their own worktree are not checked.

## Detached buttons

When the project has a shared button, the Detached buttons section counts the buttons that skip it: raw `button` elements, links styled as buttons and `role="button"` elements. The shared button is the component (such as `Button`) or class (such as `btn`) used most. Each row shows `file:line` and how it differs from the nearest variant in padding, radius, colour and font. **Use <Button variant="…">** sends your agent the exact place, variant and import, because turning an element into a component is not a mechanical edit.

Every write from this page goes through the editor's own edit path: Link, Link all, Exception and Restore each appear in [Changes](/editing/undo-and-changes/) and in undo. **Create text style** and **Use <Button>** are requests to your agent, so its edits are tracked as agent changes.

Agents get the same checks through `feega_tokens unlinked_sizes`, `feega_tokens link_sizes`, `feega_tokens unlinked_colors`, `feega_tokens link_colors`, `feega_tokens unlinked_text`, `feega_tokens link_text` and `feega_tokens detached_buttons`. `feega_tokens link_colors` and `feega_tokens link_text` go through the running editor, so they land in its undo and Changes; with no editor running they write the files directly and the result says so. Drift also appears in Checks.
