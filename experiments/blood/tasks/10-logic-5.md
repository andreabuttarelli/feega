Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 15 modules, 1162 lines. Modules already in src/ are done: import and reuse them. Port dependencies first. Constants or enums imported from outside inspect/src/webview: copy only what you need into the module that uses it, no shared file.

- ../../../inspect/src/webview/bottom-bar.ts
- ../../../inspect/src/webview/canvas-room.ts
- ../../../inspect/src/webview/editor-mode.ts
- ../../../inspect/src/webview/views.ts
- ../../../inspect/src/webview/board-tree.ts
- ../../../inspect/src/webview/structure-menu.ts
- ../../../inspect/src/webview/home/product/product-say.ts
- ../../../inspect/src/webview/library.ts
- ../../../inspect/src/webview/file-ref.ts
- ../../../inspect/src/webview/phone-board.ts
- ../../../inspect/src/webview/view-manners.ts
- ../../../inspect/src/webview/home/product/idea.ts
- ../../../inspect/src/webview/carry-phone.ts
- ../../../inspect/src/webview/flow-pictures.ts
- ../../../inspect/src/webview/phone-flow.ts

For each module: one file src/<name_with_underscores>.blood (prefix the folder name if two share a name) in its own namespace, same function names in snake_case. Translate every case of its .test.ts, when it has one, into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Keep JS behaviour where it differs (number to text, rounding, UTF-16 string indexes, regex, undefined). A module that cannot be ported: skip it and say why.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-5.md, max 25 lines: totals, then not done. Claim only what `blood test` showed.
