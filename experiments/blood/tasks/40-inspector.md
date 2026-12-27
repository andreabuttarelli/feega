Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments. No fake data: what is not connected says so.

Goal: the properties panel (text, spacing, size, colours, fills, effects, motion), shown in edit mode.
Read tasks/MAP.md for the sources of batch 3. The real UI is the reference, running on http://127.0.0.1:4791 (do not click publish, share, sign in, agent or install controls; send nothing to an agent). Save its pictures in ref/inspector/.

You own ONLY feega/src/inspector.blood and feega/web/area-inspector.js (add more files only with the same prefix). Do not edit main.blood, left.blood, right.blood, engine.js, embeds.js or svelte-blood: report what you need changed.
Wiring already exists: State.inspector and Msg for your area call Inspector.hear(rows) and Inspector.update(msg); update returns a JSON string that is sent to the engine, or "". In area-inspector.js, listen to the window event "feega-message" (event.detail is the engine message), forward rows with globalThis.feegaSay("inspector", rows), rows are tab separated. The pane function inspector_pane is mounted by main.blood: draw there.
Messages: ../../inspect/src/messages.ts. Controls: kit.* (svelte-blood/kit/ui).
Every change to the user's project is made only on a copy you create yourself, never through the engine on :4791 unless it is undone.

Build: sh feega/build.sh. Compare your pictures with the real ones. Write tasks/REPORT-40.md, max 25 lines: done, not done, lines needed in shared files, last build. Claim only what you saw.
