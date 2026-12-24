---
title: Import tokens from Figma
description: Bring colours, text styles and shadows from a Figma file into your project, review the diff, and write it as one change you can undo.
sidebar:
  order: 1
---

**Import from Figma** sits at the top of the **Tokens** tab in the left bar. It reads the design tokens of a Figma file and writes the ones you choose into your stylesheets.

## Connect Figma once for the team

1. Open the **Tokens** tab and click **Import from Figma**.
2. **Sign in** to your Feega account if you are signed out. The rest of the extension works without an account; only this feature needs it.
3. Click **Connect Figma for your team**. Figma opens in the browser. Approve access there. You never paste a token.

The connection belongs to the team, not to you. Everyone on the team can import with it. Only owners, admins and developers can connect or disconnect it. Other members see who connected it.

## Import a file

1. Paste a Figma file link, such as `https://www.figma.com/design/<key>/<name>`, or the file key.
2. Click **Read tokens**. A table opens with one row per token: the token name, the value in Figma, the value in your code, and the action.
3. Review it. Every row that changes something is selected. Use the checkbox in the header to select or clear all.
4. Click **Apply**.

| Action | Meaning |
| --- | --- |
| Add | The project has no token with this name. It is added. |
| Update | The token exists with another value. Its declaration is rewritten in place. |
| Skip | The value already matches. Nothing is written. |

Everything is written as a single change. **Undo** or the **Changes** list reverts all of it at once.

## What is imported

The file's local styles, published or not: colour styles, text styles (the font family and the size) and effect styles as shadows. If the file has local variables and your Figma plan allows reading them, variables are imported too, with a row for each mode that differs from the default, for example `Dark`.

Reading variables needs a Figma Enterprise plan. On any other plan Feega imports the styles and shows the note "Variables need Figma Enterprise, imported styles."

Figma limits how often an account can read a file, and the limit depends on the plan and the seat. When it is reached, Feega says "Figma is limiting file reads for this account" and you can read the file again later.

## Names

Figma names are mapped to the token names your project uses. A slash path becomes a dashed variable name, and a leading group such as `color` or `radius` is not repeated:

| Figma | Project |
| --- | --- |
| `color/primary/500` | `--color-primary-500` |
| `radius/md` | `--radius-md` |
| `spacing/4` | `--spacing-4` |
| `Heading/H1` (font) | `--font-heading-h1` |
| `Heading/H1` (size) | `--text-heading-h1` |
| `Elevation/Card` (shadow) | `--shadow-elevation-card` |

These are the Tailwind 4 `@theme` keys, and the same names work as plain CSS custom properties.

## Where it writes

Tokens are written to the CSS custom properties your stylesheets already declare: inside `@theme` for Tailwind 4, or `:root` for plain CSS. A mode such as `Dark` is written to the block of that mode, for example `.dark`. A mode with no block in your stylesheets is reported and skipped.

A project with no stylesheet that holds tokens gets a new one where its framework expects it (`src/app.css` in SvelteKit, `globals.css` next to the layout in Next.js, `src/index.css` in Vite). The layout or entry file imports it, and the import says where it went. One undo removes both. Other projects are not written to.

## Components and screens

This is on by default. Turn `feegaInspect.figmaComponents` off in the settings to import tokens only. The import opens as a full-window view, also from the import button next to the plus in the **Pages** and **Components** headers. It lists the file's components as cards with a live preview and the number of variants. The tokens sit below as one strip that opens on demand.

Every card is on by default and is written as a React or Svelte component in `src/components/figma` or `src/lib/components/figma`. Click a card to leave it out. Hover a card to play its variants. With more than eight components they are grouped (Buttons, Inputs, Cards), above twelve a search box appears, and **All** and **None** switch every card.

When you already have a component with the same name, the card says so and offers **Use mine** or **Add as new**. With **Use mine**, the Figma properties are matched to yours, for example `Type=Primary` to `intent="main"`. Names that agree are matched without asking. Values that mean the same (primary and main) or whose fills are close (orange and amber) are matched for you. Only a value with no counterpart is asked about: the card shows a question chip that opens a side panel, the main button reads "1 question left" and takes you there, and the choice is stored in `.feega/figma-links.json`.

A card notes variants that were duplicates or incomplete, with the details one click away. Click **variants** to see each one. Image fills are downloaded through the same team connection into `public/figma` (`static/figma` in SvelteKit). An image that cannot be read is listed with the layer name and the reason.

When it is done, the view shows what arrived. **Put one on the page** closes it and points you to the plus button; **Undo** takes it all back.

Apply writes tokens, components, links and images as one change, and one undo takes all of it back. In the Components list, select an element on the page and use the plus button on a component to add it after that element, for example `<Button variant="primary" />`. Vue and Astro projects import tokens only.

## What comes in and what does not

Comes in:

- Layout: auto layout as flex, grids, padding, gaps, fixed, hug and fill sizes.
- Fills: solid colours, linear and radial gradients, and images.
- Strokes: the colour, thickness and side of each stroke, including one-sided borders and dividers, dashed strokes, several strokes on one layer, and strokes on text.
- Corner radii, drop and inner shadows, opacity, and layers turned by a rotation.
- Text: font, size, weight, line height, letter spacing, alignment, case, and runs styled differently inside one text.
- Vectors, icons and boolean shapes, written as inline SVG.
- Components with their variants and properties, and top-level frames as pages or boards.

Does not come in: prototype links and animations, blur and other layer effects, blend modes, gradient strokes, fonts themselves (Feega uses the family name), plugins data, and comments. A layer Feega cannot read is listed with its name, so nothing is dropped in silence.

## Figma's read limit

Feega reads files through Figma's API. Figma limits how often an account can read a file, depending on the plan and the seat. When the limit is reached Feega says "Figma is limiting file reads for this account". Wait and read again; what was already imported stays.

Feega is not affiliated with Figma or Penpot.
