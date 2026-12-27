Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. No code comments. Never start a server you do not stop yourself. Headless Playwright is allowed. No fake data: what is not connected says so.

Goal: the worktree and branch menus, working with the real engine on a copy of a project you make, never on the one behind :4791 unless undone.
1:1 with the real app at http://127.0.0.1:4791, viewport 1024x720, in the chat-first layout you see on first load (ref/real-engine.png): the chat stays on the left, panels float over the stage. Do not change the real app's settings or layout: others use it. You may open menus and panels there; never confirm a publish, share, sign in, install, delete or git action, and send nothing to an agent. Save pictures of the real one in ref/git/.

You own ONLY feega/src/git.blood and feega/web/area-git.js (more files only with the same prefix). Do not edit main.blood, panels.blood, engine.js or svelte-blood: report the lines you need there.
Wiring exists: State holds your struct, Msg routes to its update (returns JSON for the engine or ""), feega/web/area-git.js sends rows with globalThis.feegaSay("git", rows) after the window event "feega-message"; your pane function git_pane in your .blood file is already mounted over the stage or the app by panels.blood. A floating panel is an overlay box: see right_menu in feega/src/right.blood. The live page is an HTML layer above the canvas (feega/web/embeds.js): a panel over the stage is hidden behind it unless that layer is clipped; task 42b solves this for all panels, do not solve it yourself.
Messages: ../../inspect/src/messages.ts. Controls: feega's kit, svelte-blood/kit/ui.

Build: sh feega/build.sh. Write tasks/REPORT-59.md, max 20 lines: done, not done, lines needed elsewhere, last build. Claim only what you saw.
