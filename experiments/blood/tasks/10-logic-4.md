Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 23 modules, 2529 lines. Modules already in src/ are done: import and reuse them. Port dependencies first. Constants or enums imported from outside inspect/src/webview: copy only what you need into the module that uses it, no shared file.

- ../../../inspect/src/webview/app-address.ts
- ../../../inspect/src/webview/board-component.ts
- ../../../inspect/src/webview/board-frame.ts
- ../../../inspect/src/webview/board-view.ts
- ../../../inspect/src/webview/canvas-card.ts
- ../../../inspect/src/webview/canvas-layout.ts
- ../../../inspect/src/webview/component-props.ts
- ../../../inspect/src/webview/device-stage.ts
- ../../../inspect/src/webview/edge-presets.ts
- ../../../inspect/src/webview/external-pages.ts
- ../../../inspect/src/webview/flow-anchors.ts
- ../../../inspect/src/webview/flow-boxes.ts
- ../../../inspect/src/webview/flow-layout.ts
- ../../../inspect/src/webview/flow-route.ts
- ../../../inspect/src/webview/flows.ts
- ../../../inspect/src/webview/page-height.ts
- ../../../inspect/src/webview/page-mode.ts
- ../../../inspect/src/webview/page-view.ts
- ../../../inspect/src/webview/page-wheel.ts
- ../../../inspect/src/webview/pages.ts
- ../../../inspect/src/webview/sizes.ts
- ../../../inspect/src/webview/swarm-engine.ts
- ../../../inspect/src/webview/swarm-scenario.ts

For each module: one file src/<name_with_underscores>.blood (prefix the folder name if two share a name) in its own namespace, same function names in snake_case. Translate every case of its .test.ts, when it has one, into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Keep JS behaviour where it differs (number to text, rounding, UTF-16 string indexes, regex, undefined). A module that cannot be ported: skip it and say why.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-4.md, max 25 lines: totals, then not done. Claim only what `blood test` showed.
