Work ONLY in experiments/blood (you may READ ../../inspect/src, ../../packages and tasks/PARITY.md). No external network, no installs, no git commit or push. No code comments. Never start a server you do not stop yourself; never stop a process you did not start. Headless Playwright is allowed. No fake data: what is not connected must say so.

The real app 0.11 runs at http://127.0.0.1:4791 (1024x720, chat-first): match it 1:1 and compare pictures. Do not change its settings, send nothing to an agent, publish nothing; change project files only on your own copy of a fixture with its own engine that you stop.
The live page is an HTML layer above the canvas: a panel over it must report its rectangle with panel_box or a v.surface hole (see feega/src/panels.blood), slot 292. All .blood files share one namespace: prefix every new name with chatwin. Do not wrap globalThis.feegaSend in a way that can call itself; after your change the page must load with no page error.
Put only PNG pictures in ref/chatwin. No logs, scripts or engine replies anywhere in the repo.
Build: sh feega/build.sh. Write tasks/REPORT-73.md, max 20 lines: done, not done, exact lines needed elsewhere. Claim only what you saw.

Goal: the floating chat and moving the chat: chat on the left or on the right, floating window you can drag and resize, several chats side by side or grouped, remembered after reload (chat-windows.svelte.ts, chat-dock.svelte.ts, chat-columns.ts).

You own feega/src/chatwin.blood, feega/web/area-chatwin.js and feega/src/place.blood (the window layout). Do not edit talk.blood (another worker owns it). Do not edit feega/src/main.blood or panels.blood: your area (ChatPlaceArea) already has its State field, message and pane mounted.
