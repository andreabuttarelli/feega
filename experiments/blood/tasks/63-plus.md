Work ONLY in experiments/blood (you may READ ../../inspect/src, ../../packages and tasks/PARITY.md). No external network, no installs, no git commit or push. No code comments. Never start a server you do not stop yourself; never stop a process you did not start. Headless Playwright is allowed. No fake data: what is not connected must say so.

The real app 0.11 runs at http://127.0.0.1:4791 (1024x720, chat-first): match it 1:1 and compare pictures. Do not change its settings, send nothing to an agent, publish nothing, and change project files only on your own copy of a fixture with its own engine that you stop.
The live page is an HTML layer above the canvas: a panel over it must report its rectangle with panel_box or a v.surface hole (see feega/src/panels.blood), slot 210. All .blood files share one namespace: prefix every new name with plus. Do not wrap globalThis.feegaSend in a way that can call itself; after your change the page must load with no page error.
Put only PNG pictures in ref/plus. No logs, scripts or engine replies anywhere in the repo.
Build: sh feega/build.sh. Write tasks/REPORT-63.md, max 20 lines: done, not done, lines needed elsewhere. Claim only what you saw.

Goal: the top-bar "+" (Open views) menu: search box and add, designs, page (submenu), app flows, boards, design system, data, changes. Also the page chip menu if it is missing. Items open the area: .BoardsArea(.Open), .SystemArea(.Open), .DataArea(.Open), .ChangesArea(.Open), .FlowsArea(.Toggle), .AddArea(.Toggle). The app flows tab must appear in the top bar only after it is opened, as in the real app.

You own feega/src/plus.blood, feega/web/area-plus.js, and the top bar part of feega/src/right.blood; you may edit flows_tabs in feega/src/flows_map.blood only to hide the tab while closed. Do not edit feega/src/main.blood or panels.blood: your area already has its State field, plus message and pane mounted.
