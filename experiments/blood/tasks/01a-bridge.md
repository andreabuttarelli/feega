Work ONLY in experiments/blood (you may READ ../../inspect/src). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments. No fake data. Do NOT edit left.blood, right.blood or main.blood.

Do points 1, 2 and 3 of tasks/01-engine-bridge.md (proxy, engine.js, engine.blood), plus points 6 and 7 as far as they live in web/ files. The UI wiring in left.blood and right.blood is a later task: make s.project hold everything it needs (project name, branch, current route, static routes, app url, connected or not) and list those fields in the report.

The engine is running on http://127.0.0.1:4791.
Verify with a script: serve feega/build/web/dist on a free port, open it headless, check that the engine messages reach Blood, and that an upgrade with a foreign Origin and one with a foreign Host are both refused with 403. Stop your server after.

Build: sh feega/build.sh. Write tasks/REPORT-01a.md, max 25 lines: done, not done, last build passed or not, and every line you need changed in main.blood. Claim only what you checked.
