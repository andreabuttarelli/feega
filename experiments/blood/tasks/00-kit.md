Work ONLY in experiments/blood (you may READ ../../inspect/src/webview). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed (root node_modules). No code comments. No fake data in the real app.

Goal: the basic controls of the Feega UI in Blood, each matching the real one: button, field, menu, card, switch, slider, colour picker, dialog, select, rich text.

The real engine UI runs on http://127.0.0.1:4791 (viewport 1024x720, deviceScaleFactor 2). Do not click publish, share, sign in, agent or install controls, and type nothing into the chat.

1. Write ref/shoot-controls.mjs: opens the real UI and saves one picture per control it can reach into ref/controls/. For each control also record its computed sizes, colours, radius and font in ref/controls/measures.json. A control you cannot reach: read its Svelte source and CSS in ../../inspect/src/webview and say so in the report.
2. Implement the controls in svelte-blood/kit/ui/controls.blood (namespace kit). Read base.blood and view.blood first and reuse them. Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/ (grep std.sig, never read it whole).
3. Gallery: gallery/src/main.blood shows every control in all its states. Build it the way feega/build.sh builds the app (write gallery/build.sh, reuse feega/overlay and feega/web, do not edit them). Photograph it with node shot.mjs.
4. Look at your pictures next to the real ones and fix differences. Try interaction (open menu, move slider, toggle switch) with a shot.mjs script.

Where Blood 0.0.23 cannot do something, say exactly what and do not fake it.
Write tasks/REPORT-00.md, max 25 lines: done, not done, last build passed or not. Claim only what you checked.
