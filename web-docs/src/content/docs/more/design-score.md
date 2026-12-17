---
title: Design score
description: Grade the design of a page from 0 to 100 with npx feega score, in the free web tool, or through the design-score agent skill.
sidebar:
  order: 13
---

The design score grades how well a page is designed, from 0 to 100. It measures type, colour, spacing, hierarchy, accessibility, layout, the footer, the section mix and the copy, and it counts how much the page looks AI-made. A generic AI landing page lands near 50. A polished product site reaches 85 or more.

## From the terminal

```bash
npx feega score <address> [--json] [--out dir]
```

The address is a public page. A bare domain such as `example.com` works. Feega opens it in a headless browser at 1440px and at 390px, measures every rule from the rendered page, saves `desktop.png` and `mobile.png` in `--out` (default `feega-score`) and prints a table with the overall score and a score per category at each size.

`--json` prints one JSON document instead: the overall score and letter, the categories at each size with their reason, and up to three findings per category, each with the selector, the measured value, why it matters and the fix. The paths of the screenshots are in `shots`.

The overall score is the desktop score at 70% and the phone score at 30%. Playwright and Chromium are installed for you into `~/.feega/import-runtime` the first time.

## Categories

| Category | Weight |
|---|---|
| AI slop | 30 |
| Craft | 25 |
| Clutter and defaults | 25 |
| Typography | 9 |
| Colour | 7 |
| Spacing and layout | 8 |
| Hierarchy | 8 |
| Consistency | 5 |
| Accessibility | 8 |
| Layout and composition, with the footer | 8 |
| Section mix | 8 |
| Copy and clarity | 8 |

The overall score is the weighted average, scaled down when AI slop is high or when craft and clutter are low. A page made on purpose, with a distinctive typeface and a clear grid, is not scored as neglected.

## In the browser

[feega.app/tools/design-score](https://www.feega.app/tools/design-score) is free and needs no sign-up. Paste an address for an instant AI slop check, then open the prepared review prompt in ChatGPT, Claude, Perplexity, Grok or Mistral. The prompt holds the address and the grading rubric, and asks for a score out of 100, a score per category and the fixes.

## As an agent skill

The `design-score` plugin gives a coding agent a skill that runs `npx feega score --json`, reads the screenshots, judges the copy and the originality that a measurement cannot see, and answers with the score and the fixes. In a Feega project it offers to apply the fixes in your source.

```
/plugin marketplace add andreabuttarelli/feega
/plugin install design-score@feega
```

Ask "score the design of example.com".

## In the editor

**Audit design** in the Checks menu shows the score, the desktop and phone scores and the per-category scores for the page you are editing, or a notice when Chrome is missing, with each finding as a badge on its element. See [Page problems](/editing/page-problems/#design-score).
