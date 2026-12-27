Work ONLY in experiments/blood/logic (you may READ ../../../inspect/src). No external network, no installs, no git commit or push. No code comments.

Goal: port these pure TypeScript modules of the Feega UI to Blood, same behaviour. 20 modules, 1165 lines. Modules already in src/ are done: import and reuse them. Port dependencies first. Constants or enums imported from outside inspect/src/webview: copy only what you need into the module that uses it, no shared file.

- ../../../inspect/src/webview/pane-layout.ts
- ../../../inspect/src/webview/content-outline.ts
- ../../../inspect/src/webview/outline-probe.ts
- ../../../inspect/src/webview/page-form.ts
- ../../../inspect/src/webview/flow-fold.ts
- ../../../inspect/src/webview/flow-session.ts
- ../../../inspect/src/webview/swipes/card-words.ts
- ../../../inspect/src/webview/swipes/swipe-words.ts
- ../../../inspect/src/webview/page-menu.ts
- ../../../inspect/src/webview/page-title.ts
- ../../../inspect/src/webview/code-highlight.ts
- ../../../inspect/src/webview/code-lang.ts
- ../../../inspect/src/webview/agent-status.ts
- ../../../inspect/src/webview/chat-list.ts
- ../../../inspect/src/webview/canvas-pinch.ts
- ../../../inspect/src/webview/figma-titles.ts
- ../../../inspect/src/webview/import-sources.ts
- ../../../inspect/src/webview/home/agent-reply.ts
- ../../../inspect/src/webview/error-line.ts
- ../../../inspect/src/webview/welcome-choices.ts

For each module: one file src/<name_with_underscores>.blood (prefix the folder name if two share a name) in its own namespace, same function names in snake_case. Translate every case of its .test.ts, when it has one, into a Blood test in the same file. Never edit a test to make it pass and never drop a case: if Blood cannot express one, say which and why. Keep JS behaviour where it differs (number to text, rounding, UTF-16 string indexes, regex, undefined). A module that cannot be ported: skip it and say why.

Blood docs: ~/.blood/toolchains/v0.0.23/share/skill/SKILL.md, references/, std.sig (grep it, never read it whole). Run `blood test` in this folder after each module.

Write ../tasks/REPORT-10-7.md, max 25 lines: totals, then not done. Claim only what `blood test` showed.
