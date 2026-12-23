---
title: Import tokens from Penpot
description: Bring design tokens, colours and typographies from a Penpot file into your project, review the diff, and write it as one change you can undo.
sidebar:
  order: 2
---

**Import from Penpot** sits next to **Import from Figma** at the top of the **Tokens** tab in the left bar. It reads the design tokens of a Penpot file and writes the ones you choose into your stylesheets.

It works with `design.penpot.app` and with a Penpot you host yourself. Feega reads the file from the computer it runs on, so an instance on your own network works too. You don't need a Feega account.

## Import a file

1. In Feega, open the **Tokens** tab and click **Import from Penpot**.
2. Add an access token. In Penpot open **Your account**, then **Integrations**, create a personal access token and paste it. Change the address if your Penpot is not `design.penpot.app`. Click **Continue**.
3. Open the file in Penpot, copy its address and paste it. Click **Read tokens**.
4. Click **Import the file**. The review is the one Figma uses: the tokens, the components and the screens of the file. Penpot is on by default; turn `feegaInspect.penpot` off in the settings to hide it.
5. Review it. Every row that changes something is selected. Each screen can become a page, a board or be skipped.
6. Click **Apply**.

A screen is a top-level board of 320 by 480 or more that is not a component. Boards that share a name, like `Home desktop` and `Home phone`, become one responsive page.

Everything is written as a single change. **Undo** or the **Changes** list reverts all of it at once.

Once a token is saved or set in `.env`, Feega skips step 2. **Use another token** brings it back.

## Put a board in code

After step 3 you can also insert a board instead of importing tokens.

1. Select an element in the page. The board goes right after it.
2. Pick the board in the list. A board link, copied from Penpot with `board-id` in the address, picks it for you.
3. Click **Insert board**.

Feega writes the board as code you can edit. Flex and grid layouts stay flex and grid, children of a board without a layout are placed where they are, paths become inline SVG, and text keeps its font, size, weight and alignment. A Tailwind project gets classes; any other gets rules in the component's style block or stylesheet. Component instances are written as they look in the file, overrides included.

Images and embedded SVG layers are left out, and Feega says how many. **Undo** takes the board out again.

## Your access token

The token is saved on your computer, in `~/.config/feega/penpot.json`, after Penpot accepts it. There is one per Penpot instance, and it is sent only to that instance. If Penpot refuses it later, Feega deletes it and asks for a new one. To remove it yourself, delete the file.

If you host Penpot, access tokens need the `enable-access-tokens` flag in `PENPOT_FLAGS`.

## Token and file from .env

Set them in the `.env` of the project, or in `.env.local` to keep them out of git:

```bash
PENPOT_TOKEN=your-access-token
PENPOT_URL=https://design.penpot.app/#/workspace?team-id=…&file-id=…
```

With `PENPOT_TOKEN` Feega asks for no token. `PENPOT_URL` fills in the file address, or only the instance when it is not a file link. A token from `.env` is never copied to `penpot.json`. A token from `.env` goes to `design.penpot.app` at once. For any other host Feega asks once, and remembers your answer in `~/.config/feega/penpot-hosts.json`. Even then Feega sends it over `https` only, or over `http` to this computer or a private network address. Agents never ask: they refuse a host you have not confirmed in Import from Penpot. A Penpot file larger than 64 MB is not read.

## In Feega Cloud

Set `PENPOT_TOKEN`, and `PENPOT_URL` if you like, as Cloud variables of the project. Everyone on the team who opens the project in Cloud imports with that token, and nobody types it. Cloud variables win over a `.env` file with the same name.

Feega Cloud reaches only public addresses, such as `design.penpot.app` or a Penpot you host on the internet. For a Penpot on your own network, such as a tailnet, use the extension or `npx feega`.

## Ask your agent

Agents connected to `npx feega` read Penpot with `feega_penpot`: the boards of a file, the shape tree of a board and the tokens. They use the same `.env` or saved token, read only, and need no Feega account.

## What is imported

| Penpot | Project |
| --- | --- |
| Color token, library colour | `--color-*` |
| Font family token | `--font-*` |
| Font size token | `--text-*` |
| Typography token, library typography | `--font-*` and `--text-*` |
| Border radius token | `--radius-*` |
| Spacing token | `--spacing-*` |
| Shadow token | `--shadow-*` |
| Dimension token | Radius, spacing or size, when its name says which |

References such as `{color.brand}` and math such as `{spacing.base} * 2` are worked out, and the result is written. If a token and a library colour have the same name, the token wins.

Everything else is left out, and Feega says how many: gradients, images, other token types, and values it cannot work out. Tokens from a linked shared library are not read: import that library's file too.

A dot in a token name becomes a dash, and a leading group such as `color` or `spacing` is not repeated: `color.primary.500` becomes `--color-primary-500`.

## Themes

In each theme group one theme is the base: the one called `Light`, or else the active one, or else the first. The other themes get a row for each token that differs, written to the block of that mode in your stylesheets, for example `.dark` for a theme called `Dark`. A theme with no matching block is reported and skipped.

Once a file has themes, token sets that no theme uses are not read.

## What comes in and what does not

Comes in:

- Layout: flex and grid boards with their gaps and padding, and free children placed where they are.
- Fills: solid colours and gradients.
- Strokes: solid, dashed and dotted strokes with their colour, thickness and alignment, several strokes on one layer, and strokes on text.
- Corner radii, drop and inner shadows, opacity and rotation.
- Text: font, size, weight, line height, spacing, alignment, and runs styled differently inside one text.
- Paths, round line caps and boolean shapes, written as inline SVG.
- Component copies, as they look in the file.

Does not come in: images and embedded SVG layers (Feega says how many were left out), blur and other layer effects, blend modes, interactions, and fonts themselves.

Feega is not affiliated with Figma or Penpot.
