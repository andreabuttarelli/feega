Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. No code comments. Never start a server you do not stop yourself. Headless Playwright is allowed.

Two goals.
1. Any panel Blood draws over the stage must be visible above the live page and take its own clicks. The live page is an HTML layer above the canvas (feega/web/embeds.js). Solve it once, for every panel in feega/src/panels.blood (for example Blood reports the panel rectangles and the page layer is clipped around them). Say in the report what a panel has to do, if anything. Keep wheel zoom and pan over the page working in Chromium and WebKit.
2. Layers: the panel in feega/src/tree.blood was built as a column. In the real app (http://127.0.0.1:4791, 1024x720, layers icon in the bottom dock) it is a rounded panel floating over the top left of the stage, with title, fold chevron and tree; the chat stays. Match it, delete ref/tree/real-layers.png (old layout). Keep the pages, components and library code reachable as the real app does; if you cannot find how, say so.

Do not change the real app's settings or layout. You own feega/src/tree.blood, feega/web/area-tree.js, and for goal 1 embeds.js and panels.blood. Build: sh feega/build.sh. Write tasks/REPORT-42b.md, max 20 lines.
