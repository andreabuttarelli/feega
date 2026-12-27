Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. No code comments. Headless Playwright allowed; start no server you do not stop.

The layers panel in feega/src/tree.blood was built to replace the chat. That is wrong. In the real app (http://127.0.0.1:4791, viewport 1024x720, click the layers icon in the bottom dock) the chat stays, and layers is a rounded panel floating over the top left of the stage, with a title, a fold chevron and the tree. ref/real-engine.png is the right shell; ref/tree/real-layers.png is the OLD shell, delete it.

Goal: in layers mode show that floating panel, as close to the real one as you can, over the stage; the chat stays. Keep the pages, components and library code, reachable as in the real app (find where this shell puts them); if you cannot find it, say so.

You own feega/src/tree.blood, feega/web/area-tree.js and, only for mounting floating panels, feega/src/right.blood. Mount inspector_pane the same way for edit mode (still a stub: main.blood no longer mounts either). The live page is an HTML layer above the canvas (feega/web/embeds.js), so the panel must not be hidden behind it: check your picture, and report the lines needed in embeds.js if it is.

Build: sh feega/build.sh. Write tasks/REPORT-42b.md, max 15 lines.
