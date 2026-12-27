Work ONLY in experiments/blood (you may READ ../../inspect/src, ../../packages and tasks/PARITY.md). No external network, no installs, no git commit or push. No code comments. Never start a server you do not stop yourself; never stop a process you did not start. Headless Playwright is allowed. No fake data: what is not connected must say so.

The real app 0.11 runs at http://127.0.0.1:4791 (1024x720, chat-first): match it 1:1 and compare pictures. Do not change its settings, send nothing to an agent, publish nothing; change project files only on your own copy of a fixture with its own engine that you stop.
The live page is an HTML layer above the canvas: a panel over it must report its rectangle with panel_box or a v.surface hole (see feega/src/panels.blood), slot 290. All .blood files share one namespace: prefix every new name with pagelist. Do not wrap globalThis.feegaSend in a way that can call itself; after your change the page must load with no page error.
Put only PNG pictures in ref/pages. No logs, scripts or engine replies anywhere in the repo.
Build: sh feega/build.sh. Write tasks/REPORT-71.md, max 20 lines: done, not done, exact lines needed elsewhere. Claim only what you saw.

Goal: support for ALL the pages of the project: the full pages list with search, folders and groups (PagesList.svelte), the page menu, the address bar with dynamic routes where you search and pick slug values including the error page (PageAddress.svelte, params-bar.ts, SampleMenu), and the code problems: badges per page, "With problems" filter, opening a problem (ProblemBadges, site-issues.ts, problem-actions.ts). Every route found by the engine must open on the canvas.

You own feega/src/pagelist.blood, feega/web/area-pagelist.js. Another worker owns the top bar (right.blood, plus.blood): report the lines needed there. Do not edit feega/src/main.blood or panels.blood: your area (PagesArea) already has its State field, message and pane mounted.
