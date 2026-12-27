Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 13 modules, 623 lines.

- ../../../inspect/src/webview/home/intent.ts
- ../../../inspect/src/webview/units.ts
- ../../../inspect/src/webview/page-titles.ts
- ../../../inspect/src/webview/webp-encoder.ts
- ../../../inspect/src/webview/canvas-labels.ts
- ../../../inspect/src/webview/phone-gate.ts
- ../../../inspect/src/webview/sheet-back.ts
- ../../../inspect/src/webview/phone-hold.ts
- ../../../inspect/src/webview/flow-opening.ts
- ../../../inspect/src/webview/interactive-tokens.ts
- ../../../inspect/src/webview/board-sharp.ts
- ../../../inspect/src/webview/board-shelf.ts
- ../../../inspect/src/webview/normal-value.ts

For each module: one file src/<name_with_underscores>.blood in its own namespace, same function names in snake_case. Translate every case of its .test.ts into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Where JS behaves differently from Blood (number to text, rounding, UTF-16 string indexes, regex, undefined), keep the JS behaviour.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-2.md, max 25 lines: per module "name: TS cases / Blood tests passing", then not done. Claim only what `blood test` showed.
