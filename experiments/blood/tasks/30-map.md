Work ONLY in experiments/blood/tasks (you may READ ../../inspect/src/webview and ../../src). No external network, no installs, no git commit or push. No code.

Goal: the map for one Blood UI covering the desktop app, the web app (../../src/routes) and the phone UI (Phone*.svelte). Read the sources, do not guess.

Write MAP.md:
1. One table of screens: screen, desktop files, web app files, phone files, data it needs (engine message or web API route). Desktop design wins where they overlap: say for each web screen how it changes to fit it.
2. What exists only in the web app or only on the phone.
3. What a canvas UI cannot safely do itself (password and autofill fields, OAuth redirects, payment, file pick) and needs a real browser element.
4. Task batches that do not share a Blood file, in order, each with its sources.
Every file name you cite must exist.
