---
title: Let your agent see the page
description: Feega gives Claude Code, Cursor or Codex eyes, so it can design in a variant, look at the result on desktop and phone, fix what is wrong and leave the change for you to apply.
sidebar:
  order: 8
---

An agent that edits a page blind guesses at spacing, contrast and mobile. Five Feega tools close the loop: it looks, finds what is wrong, fixes it and looks again, in a [page variant](/editing/page-variants/) so your files stay as they are.

[Connect your agent](/more/connect-your-agent-via-mcp/) first. The tools need Feega open in the project (`npx feega` or the VS Code panel) and the project set up with `feega-source-map`. Looking at a page needs a headless Chrome on your machine: if there is none, the tool says so, and `npx playwright install chromium` adds one.

## The tools

| Tool | Returns |
|---|---|
| `feega_screenshot look` | A screenshot of a route at `desktop` (1440), `tablet` (768) or `phone` (390), and an outline of the visible elements. Pass `variant` to look at a variant instead of the base page. |
| `feega_check` | The problems of one route, or of every static route: broken links, uncaught errors, failed requests, sideways scroll on a phone and clipped text. |
| `feega_check score` | The design score of a route, measured on desktop and phone: overall, per screen, per category, and every finding with its selector, source file and line, measured value, why and fix. Pass `route`, or leave it out for the page shown in the editor. |
| `feega_check compare` | The base page and a variant side by side as one image, and the source lines the variant changes. |
| `feega_design brief` | The project's design context: colour, font, text style, spacing, radius and shadow tokens, the type scale, breakpoints, themes and the contents of `DESIGN.md`. |

The outline has one line per element: role, text, size, position, text and background colour, font, and the source file and line to edit.

```
h1 "Plan your launch in an afternoon" 1152x59 @48,200 #14213d on #ffffff Inter 56/58.8 700 src/routes/+page.svelte:12
p "Briefs, timelines and assets." 640x30 @48,276 #c9cdd6 on #ffffff Inter 20/30 contrast 1.5 low src/routes/+page.svelte:13
```

Text that is hard to read is marked `contrast N low`: under 4.5 to 1, or under 3 to 1 for large text. Each issue from `feega_check` carries its route, severity, message, the source line when the element is mapped, and the devices that saw it. A route that was not found or would not load shows as an `unreachable` error.

`feega_check score` runs the same audit as the Audit design button in the Checks menu, in your editor. The score appears in the menu with a "run by" line naming your agent, and the findings are pinned on the elements. Pass `agent` to set the name; inside a Feega agent chat it is that agent's name. Like Audit design, it needs Chrome or Chromium; without one it returns a notice instead of a score.

`feega_screenshot look` and `feega_check` open the page in their own headless browser. Errors the page throws before Feega's bridge loads are not seen.

## The loop

Your agent gets the loop as the `feega_design_loop` prompt of the server, and as `design-loop.md` in the Feega skill (`npx skills add andreabuttarelli/feega`). In short:

1. Read `feega_design brief` and reuse its tokens.
2. Create a variant and write the new files into it.
3. `feega_screenshot look` on desktop and on phone.
4. `feega_check`, and fix every error first. Then `feega_check score`, and fix the lowest categories.
5. Critique: hierarchy, spacing rhythm, contrast, alignment, mobile, consistency with the tokens.
6. Edit the variant and look again, at most three rounds. Run `feega_check score` again to confirm the score rose.
7. `feega_check compare` the base and the variant.

The agent leaves the variant for you. It never applies it: open the variant in Feega, look at the comparison, then apply or discard it yourself.

## Before you start

- Ask for the loop by name, for example "restyle the pricing page with the Feega design loop".
- Add rules the agent should keep to `DESIGN.md` at the project root. `feega_design brief` returns it with the tokens.
- Feega listens on `127.0.0.1` only. The pictures go to the agent you connected, and nowhere else.
