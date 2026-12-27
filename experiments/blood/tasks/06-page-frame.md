Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments.

With the engine at http://127.0.0.1:4791, the live page on the stage is cut: at 1024x720 only about the top half of the home page is painted (the dark buttons are sliced, the cards under them are missing), although the iframe is 1440x900 scaled 0.39. The original at :4791 paints it all, in a taller frame. Reproduce with a screenshot, find the real cause (check chromium headed rules for transformed cross-origin iframes, and webkit), fix it, and compare frame height and content with ref/real-engine.png. Report any line needed in main.blood.
Write tasks/REPORT-06.md, max 15 lines.

Note: WebKit paints the whole page; the cut is Chromium only. Keep the transparent layer over the page (feega/web/embeds.js `shield`), and check wheel zoom and pan over the page in both browsers.
