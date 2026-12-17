---
name: design-score
description: Score the design of a web page from 0 to 100 and list the fixes. Use when the user asks how good a site or page looks, for a design score, grade or review, whether a page looks AI-made or generic, or to compare the design of two pages.
---

# Design score

Feega measures the page. You judge what a measurement cannot see: whether the copy says something, whether the look was chosen, whether it is original. The score is both, in one rubric.

The measurement is local and free. It calls no model.

## 1. Measure

Run, with the page address (a bare domain works):

```
FEEGA_TELEMETRY=0 npx feega score <address> --json --out feega-score
```

It opens the page in a headless browser at 1440px and 390px, measures it, writes `feega-score/desktop.png` and `feega-score/mobile.png` and prints one JSON document. For a page on localhost, start the dev server first and pass its address.

If it says Playwright is missing, let it install (first run only). If the page needs a login, tell the user it cannot be scored and stop.

## 2. Read

The JSON has `score`, `letter`, and per screen (`desktop`, `mobile`) a list of `categories`. Each category has a `score`, a `reason` and up to three `findings` with `title`, `selector`, `value`, `why` and `fix`.

Open both screenshots. Check that the numbers match what you see before you trust them. A deliberate, unusual design (brutalist, editorial, a distinctive typeface and a clear grid) is not neglect: do not let a rule that fires on its choices pull the grade down.

## 3. Judge what was not measured

Read the visible copy and the screenshots, then score each of these from 0 to 100 and say why in one line:

- Copy and clarity: the headline says what the product does in 10 words or fewer. The subline says for whom. Buttons use concrete verbs. No stock words (seamless, unlock, supercharge, next-gen).
- Taste and originality: one idea carries the page. Not the template stack of centred hero, icon grid, testimonials and call to action. At least two details that belong to this product only.
- Proof: numbers or named customers in the first screens.

Lower the measured copy and AI slop scores when your reading disagrees. Never raise a measured score without naming the evidence.

## 4. Answer

1. Overall as `N/100` and a letter. Weighted: AI slop 30, craft 25, clutter 25, typography 9, colour 7, spacing 8, hierarchy 8, consistency 5, accessibility 8, layout and footer 8, section mix 8, copy and clarity 8. A generic AI template does not pass about 55. A neglected page does not pass about 30. Polished product sites reach 85 or more.
2. A table: category, desktop score, phone score, one line of reasons with the measured value.
3. The 5 fixes that raise the score most, each with the concrete change: the selector, the value to use (`line-height: 1.05`, `letter-spacing: -0.03em`), and the file when you know it.
4. What is already good and should stay.

Keep it short. No praise, no filler.

## 5. Fix it

When the folder is a Feega project (it has `feega-source-map` in its dependencies, or `npx feega` runs there), ask once: "Apply these fixes in your source?" If yes, edit the source for each fix, smallest change first, run `npx feega score` again and report the new score. To tweak values visually, run `npx feega` in the folder. Never change copy without asking: wording is the owner's.
