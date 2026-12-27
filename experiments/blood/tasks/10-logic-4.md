Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 11 modules, 1262 lines. Modules already in src/ are done: import and reuse them. Port dependencies first.

- ../../../inspect/src/webview/canvas-layout.ts
- ../../../inspect/src/webview/device-stage.ts
- ../../../inspect/src/webview/flow-boxes.ts
- ../../../inspect/src/webview/flow-layout.ts
- ../../../inspect/src/webview/page-height.ts
- ../../../inspect/src/webview/page-mode.ts
- ../../../inspect/src/webview/page-view.ts
- ../../../inspect/src/webview/page-wheel.ts
- ../../../inspect/src/webview/sizes.ts
- ../../../inspect/src/webview/swarm-engine.ts
- ../../../inspect/src/webview/swarm-scenario.ts

For each module: one file src/<name_with_underscores>.blood (prefix the folder name if two share a name) in its own namespace, same function names in snake_case. Translate every case of its .test.ts, when it has one, into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Keep JS behaviour where it differs (number to text, rounding, UTF-16 string indexes, regex, undefined). A module that cannot be ported: skip it and say why.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-4.md, max 25 lines: totals, then not done. Claim only what `blood test` showed.
