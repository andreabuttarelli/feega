Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments. No fake data: what is not connected says so.

Goal: home, projects, first run and menus. The screen shows when State.start.open is true; say in the report what must open it.
Read tasks/MAP.md for the sources of batch 16. The real UI is the reference, running on http://127.0.0.1:4791 (do not click publish, share, sign in, agent or install controls; send nothing to an agent). Save its pictures in ref/start/.

You own ONLY feega/src/start.blood and feega/web/area-start.js (add more files only with the same prefix). Do not edit main.blood, left.blood, right.blood, engine.js, embeds.js or svelte-blood: report what you need changed.
Wiring already exists: State.start and Msg for your area call Start.hear(rows) and Start.update(msg); update returns a JSON string that is sent to the engine, or "". In area-start.js, listen to the window event "feega-message" (event.detail is the engine message), forward rows with globalThis.feegaSay("start", rows), rows are tab separated. The pane function start_pane is mounted by main.blood: draw there.
Messages: ../../inspect/src/messages.ts. Controls: kit.* (svelte-blood/kit/ui).
Every change to the user's project is made only on a copy you create yourself, never through the engine on :4791 unless it is undone.

Build: sh feega/build.sh. Compare your pictures with the real ones. Write tasks/REPORT-43.md, max 25 lines: done, not done, lines needed in shared files, last build. Claim only what you saw.
