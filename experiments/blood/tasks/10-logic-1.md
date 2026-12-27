Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 13 modules, 624 lines.

- ../../../inspect/src/webview/canvas-view.ts
- ../../../inspect/src/webview/who-working.ts
- ../../../inspect/src/webview/pixel-diff.ts
- ../../../inspect/src/webview/glance.ts
- ../../../inspect/src/webview/home/stage-picture.ts
- ../../../inspect/src/webview/canvas-live.ts
- ../../../inspect/src/webview/tab-scroll.ts
- ../../../inspect/src/webview/canvas-flick.ts
- ../../../inspect/src/webview/design-colour.ts
- ../../../inspect/src/webview/phone-leave.ts
- ../../../inspect/src/webview/still-there-words.ts
- ../../../inspect/src/webview/keep-same.ts
- ../../../inspect/src/webview/phone-menu.ts

For each module: one file src/<name_with_underscores>.blood in its own namespace, same function names in snake_case. Translate every case of its .test.ts into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Where JS behaves differently from Blood (number to text, rounding, UTF-16 string indexes, regex, undefined), keep the JS behaviour.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-1.md, max 25 lines: per module "name: TS cases / Blood tests passing", then not done. Claim only what `blood test` showed.
