Work ONLY in experiments/blood. No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments.

The work of tasks/04-live-page.md builds, but the picture shows two defects. See them yourself: sh feega/build.sh && node shot.mjs feega/build/web/dist feega/build/shot.png 1024 720

1. The agent icons in the "not installed" cards are invisible. They must be filled white icons, as on the right side of ref/joined-blood-vs-real.png. Find why draw_agent paints nothing.
2. The stage dots show through the live page. The page must have a white ground.

Then check with a shot.mjs script, looking at each picture: after typing and Enter there is no white focus ring; after wheel pan and ctrl+wheel zoom the page follows its frame and stays clipped by the stage, under the top bar and the tool dock.

Write tasks/REPORT-04b.md, max 15 lines: done, not done, last build passed or not. Claim only what you saw in a picture.
