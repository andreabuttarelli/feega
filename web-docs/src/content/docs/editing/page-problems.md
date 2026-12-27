---
title: Page problems
description: Every problem on the page, as a badge on the element and a list in the right bar.
sidebar:
  order: 40
---

With nothing selected, the right bar shows a summary of the page: Flow, Checks, Content and Changes. Click a row to open it.

## Badges on the page

A round badge sits on each element that has a problem. Orange is a warning, red is an error, blue is a note. Hover for the message, the source file and line, and the actions. Layers with a problem carry a dot of the same colour.

Click a badge to select the element and open its **Issues** tab. The tab sits next to **Style** in the right bar and shows a count. Cards show the source, severity, message, `file:line` and the actions. With more than one source, chips at the top filter the list.

## Checks on the canvas

On the pages canvas, each device frame draws its own problems on the page. An element with a problem gets a thin outline, orange for a warning and red for an error, and a numbered dot. Hover or click the dot for the message, then **Fix with agent** or **Ignore**.

Problems that point to no element, such as too many fonts, sit in a small chip above the frame. Click it to list them. A check that only applies to one device, such as a tap target on a phone, shows on that device only.

Markers follow the frame when you resize it, stay readable at any zoom, and refresh when the checks run again after an edit. Use the **Checks** button in the canvas top bar to hide or show them. They are on by default.

## Sources

| Source | What it finds | Action |
|---|---|---|
| Checks | Broken links, missing images, console errors, overflow | Ask agent to fix |
| Agent reviews | Notes from persona tests and reviews | Ask agent to fix |
| Impeccable | Design findings such as gradient text or low contrast | Ask agent to fix |
| Copy | Em dashes, mixed quotes, ellipses, stock AI words, odd spaces | Fix text |
| Design system | Colours and text styles not linked to a token, buttons that do not use the shared Button | Link, or Ask agent to fix |

**Fix text** rewrites the text in the source through the normal edit path, so it shows in Changes and can be undone. **Link** replaces the raw value with its token.

## Project report

When you open the pages canvas, Feega checks every page on its own. Once all are checked, a card in the corner sums up what it found and shows the three most important problems, each with the reason. Click one to open it, **Fix** to ask your agent, or **See all** for the full list.

In VS Code, the status bar shows **Feega: 3** with the number of problems. Click it to open Feega. Once a day at most, and only when the report has something new, a message names the page and the top reason, with an **Open** button. Turn it off with the `feegaInspect.notifyReport` setting, or under Notifications in Feega settings. It also needs `feegaInspect.notifications` on.

In the desktop app, the dock or taskbar badge counts the problems of your open projects plus agents waiting for permission. The same daily message appears as a system notification, and clicking it brings the project forward. The same two settings turn it off.

## Fixes on the way

Once the report is ready, your agent starts fixing the worst problems by itself: up to 3 a day per project, errors and warnings only, never the same problem twice. Fixes run one at a time in your project folder and show up in **Changes**, where you can undo them. The report card shows how many are on the way, and **Review them** opens the agents panel. It uses the agent of your open chat, or the first one installed, on your own subscription. Visitors never start one.

## Design checks

Feega reviews each page like a designer and says why something hurts, not only that it does:

| Check | When it shows |
|---|---|
| Main title too long | the `h1` has more than 10 words |
| Several main buttons side by side | more than one button in the main colour in one section |
| Too many fonts | more than 2 font families |
| Too many text sizes | more than 8 sizes |
| Filler words | copy like "innovative", "seamless", "cutting-edge" |
| Image without a description | an `img` with no `alt` |
| Tap target smaller than a finger | on a phone, a link or button under 44px |
| Height tied to the screen height | an element that grows with the screen, like a hero with `min-height: 100vh`, `100svh` or `100dvh` |

Feega measures the page at two screen heights and flags the element that grows with it. On the canvas each frame is as tall as the page, so that element fills the frame and hides the rest. This check is an error, and agents fix it first: size the element by its content, use `height` with a `max-height`, or a fixed `min-height`.

The other design checks are warnings or notes. They run on the page itself, without an AI model. Pick one and choose **Ask your agent** to have it fixed, with the reason included.

## Ignore a problem

Every card has an **Ignore** action, in the badge card and in the Issues tab. An ignored problem leaves the badges, the layer dots and the Issues list, and stays hidden after a reload.

For **Design system**, Ignore adds an exception to `.feega/design.json`. For every other source it adds the problem to `.feega/ignored.json`, which you can commit so the team shares it. Both edits show in Changes and can be undone.

Under the list, **Show ignored (N)** lists what you ignored. **Restore** brings a problem back. An ignored detached button is not listed there. Undo it from Changes.

## Hide badges

Open the Checks menu in the top bar. The **Badges** group has one switch per source and **Hide all**. The choice is kept between sessions and applies to the page badges and the layer dots.

In the chat layout, choose **page checks** in the pill's **...** menu: the checks, **Audit design**, **Badges** and **Edit page SEO** sit at the top of the **design system** tab. **outline badges** in the same menu shows or hides them all.

For a one-click switch, use the eye button next to the checks counter in the top bar, or press `Shift+I`. It hides and shows every badge and layer dot at once and keeps your per-source choices, so turning it back on restores them.

## Impeccable

Impeccable runs `npx impeccable detect --json --changed` after you save. **Audit design** in the Checks menu scans the running page. If Impeccable is not in the project, the menu offers **Install Impeccable**, which runs `npm i -D impeccable` only when you click.

## Design score

**Audit design** also grades the page you are editing, with the same engine as `npx feega score`. The Checks menu shows the score out of 100 with its letter and one line per category. Hover a category for the reason. Each finding is a badge on the element it measured, with the reason and the fix, and joins the design list in the right bar. Findings about the whole page, such as the type scale or the footer, appear in the list without a badge. The score is measured on both the desktop and the phone view of the running page, and the menu shows each number next to every category. It needs Chrome or Chromium on your computer. Without one, the menu says so and **Audit design** still shows the Impeccable findings. If the page cannot be measured, the menu gives the reason. See [Design score](/more/design-score/).
