# The design loop

Use it when the user asks you to design, restyle or fix the look of a page. You see the result, find what is wrong, fix it and look again, in a variant, so the real files stay as they are. Needs Feega open in the project (`npx feega` or the VS Code panel) and `feega-source-map` set up.

Improve a page with Feega by looking at it, not by guessing. Work in a variant so the real files stay untouched. A tool name followed by a word is that tool called with that action.

1. `feega_design brief`: read the tokens, type scale, breakpoints and DESIGN.md. Reuse them; do not invent new values.
2. `feega_variant create` for the page, then edit by writing files into it with `feega_variant write`.
3. `feega_screenshot look` on desktop, then on phone. Read the screenshot and the outline. Each outline line ends with the source file and line to edit.
4. `feega_check check` on the route, with the variant. Fix every error before polishing.
5. `feega_check score` on the route. The editor shows the same score and pins, under your name.
6. Critique against the checklist below.
7. Edit the variant to fix the worst problem, then go back to step 3 and run `feega_check score` again to confirm the score rose. Run at most 3 rounds, then stop even if the page is not perfect.
8. `feega_check compare` the base and the variant, and tell the human what changed and why.

Leave the variant for the human to review and apply. Never call feega_variant apply yourself.

## Checklist

- Hierarchy: one clear first read per screen. Heading sizes step down, and the main action stands out.
- Spacing rhythm: a few repeated steps from the brief's spacing tokens, not a new value per element. Related things sit closer than unrelated ones.
- Contrast: the outline marks text under 4.5 to 1 (3 to 1 for large text) with `contrast N low`. Fix those first.
- Alignment: elements in a column share a left edge, and rows share a baseline or a centre.
- Mobile: on phone nothing sticks out, nothing is cut, tap targets are big enough, and the order still reads well.
- Consistency: colours, fonts, radii and shadows come from the brief. A value that is not in the brief needs a reason.

## Reading the tools

- `feega_screenshot look` returns the picture and `elements`, one line per element: `h1 "Plan your launch" 640x56 @320,96 #111111 on #ffffff Inter 48/56 700 src/Hero.svelte:4`. Size is width x height, position is x,y on the page. `omitted` counts what the outline left out.
- `feega_check check` returns `issues` with route, severity, kind, message, the `src` file and line when the element is mapped, and `on`, the devices that saw it. Without a route it checks every static route on phone.
- `feega_check score` returns `overall`, `desktop`, `phone`, `categories` and `findings`. Each finding has `selector`, `source` (file:line), `measured`, `why` and `fix`. Fix the findings with the lowest category scores first. It needs Chrome or Chromium; without one it returns a `notice`.
- `feega_check compare` returns one image with Base on the left and the variant on the right, and `files`, the changed lines per file.
- `variant` on `feega_screenshot look` points it at the variant instead of the base page.

If a tool says the page did not answer, the project has no `feega-source-map`: set it up first (section 1 of the Feega skill). If it says no headless browser is installed, ask the user to run `npx playwright install chromium`. Do not start the editor for them.
