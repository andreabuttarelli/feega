# Feega UI in Blood: handoff

## Frozen on 2026-12-28

The port is paused: work moved to version 0.12 of the real app. This branch is never merged to `dev`
and never published. If it resumes, start from the native macOS canvas, the one part with a shown gain.

Known open faults:

- `feega/web/area-pagelist.js`, `installSend`: a send made inside another send is dropped, so revert,
  checkpoint and git refresh in Changes never leave. Find out why the `busy` guard exists first.
- Clicks in the Changes tab pass through to the page below; the element sheet stays open over it.
- One tab per table, view and dashboard is missing; the plus menu knows the data only after Data opened once.
- Web: `svelte-blood/targets/web/host/host.js` forwards only Enter, Escape and single characters, so
  bindings on Delete, arrows and Cmd keys cannot fire. `area-keys.js` captures Escape before other areas.
- Native: global shortcuts have no binding while a Blood view has focus.
- Missing shortcuts: E, H, I, G, Cmd+T, Delete, Cmd+D, Cmd+G, Cmd+Shift+G, Cmd+A, Shift+Enter.
- Text on Mac is about 18% thinner than in the real app: Blood turns font smoothing off.
- Add panel has no real previews. Selected chat text stays inside one block.
- With layers or add open, the breadcrumb and blue outline show above the panel.
- Chat: real replies, edits, stop and queue work on the web. Undo in the turn footer did not revert an
  agent edit, "see it" does nothing, and markdown has no tables or code copy button. Answering
  permissions and the connect flow were not tried.
- Canvas: old page pictures show during gestures in WebKit, a white border shows on zoom, clicking the
  dock also selects the element below, and the fit is not redone when the chat width changes.
- Settings: the "My relay" and "Dev server command" fields save on every key, and a late echo corrupts
  what is typed (the real app saves once). Missing: "feego may move my view", restore of Feega settings
  in Changes, and the desktop group (editor port, reopen projects, automatic updates).
- Rail: the real app gets a "Connect apps" icon at the bottom (order: apps, phone, account). Missing here.

Never verified: the native app on a screen since the last changes, boards and flows in the running app,
undo and redo, a real VS Code window, Linux and Windows page views, purchases and sign-in on iOS.

State on 27 December 2026. Goal: the complete Feega interface rewritten in Blood, looking the same as the real app and driven by the real Feega engine. It is an experiment: never merge it into `dev`, never ship it.

## Scope

One Blood UI for three products: the desktop app (`inspect/src/webview`), the web app oh.feega.app (`src/routes`: login, auth, editor sign-in, dashboard, settings, billing) and the phone UI (`Phone*.svelte`). Where they overlap (home, editor and so on) the desktop design wins and the web app adapts to it. Platform checks (Tauri, web, phone) come after the UI is stable.

Where the project runs differs per product, the UI and its messages do not:

- Web app and phone: through Feega Cloud, either a remote sandbox or a relay from one of the user's devices.
- Desktop: on the machine, and it must also run the user's app itself (dev server, files, git). The Feega Cloud backend does the same for the sandbox.

So a screen never assumes a local engine: it sends and receives engine messages, and only the transport changes.

The page on the stage is on another origin than the UI, so the UI cannot read its DOM: selection and layers must go through the engine's page bridge.

## Which original

The target is the chat-first shell the engine shows at 1024x720 (`ref/real-engine.png`): the chat always stays on the left, and layers, properties and other panels float over the stage. The older column panels are not the target.

`tasks/LINES.md` keeps the count of lines ported. Add a row with each piece.

## Where it stands

One screen exists: rail, chat with the agent list, top bar, stage with one device, tool dock. It is close to the real app at 1024x720 (`ref/real-app.png`).

Checked in Chromium: the build passes, the screen draws, typing in "ask Feego" turns the send button orange, Enter adds the message.

Not real yet:
- The agent's answer is a fixed demo text. No engine is connected.
- The device is an empty white box. `feega/web/embeds.js` puts live pages in it but is not loaded by `feega/web/patch.mjs`.
- Properties, layers, changes, flows, boards, comments, sharing, home, settings and import do not exist in this version.
- Not tested: Safari, Tauri, phone, tablet, memory use.

Known visual differences: agent icons are outlines instead of filled, agent cards are 54 px instead of 61 px, a white border shows round the chat field after sending.

An earlier try saved text, size and colour changes to source through the real engine. That code is not in this folder, so the bridge has to be written again.

## Files

| Path | What |
|---|---|
| `feega/src/main.blood` | State, messages, window layout |
| `feega/src/left.blood` | Rail and chat |
| `feega/src/right.blood` | Top bar, stage, dock |
| `feega/src/icons.blood`, `tokens.blood` | Icons and colours |
| `feega/web/` | Page host, font, patches on the built files |
| `svelte-blood/` | Svelte to Blood converter, shared kit, targets |
| `ref/` | Pictures and CSS of the real app |
| `tasks/` | Written tasks. `04-live-page.md` is next and not started |

The real interface to copy is `inspect/src/webview` in this repo, about 360 Svelte files. The messages between view and engine are in `inspect/src/messages.ts` and the socket client is in `inspect/src/webview/host.ts`.

## Setup

1. Blood **0.0.23** exactly, installed with `tools/install/install.sh` from `github.com/anomalyco/blood`, `blood` on the PATH. Blood is pre alpha, so other versions may not compile this.
2. Node 20 or newer, and `wasm-ld`, which Blood needs for WebAssembly (`brew install lld` on a Mac, the `lld` package on Linux).
3. `npm install` at the repo root, `npx playwright install chromium` for the pictures.

```bash
cd experiments/blood
sh feega/build.sh
node feega/web/serve.mjs feega/build/web/dist
node shot.mjs feega/build/web/dist out.png 1024 720
```

`shot.mjs` takes an optional last argument, the absolute path of a module exporting `async (page) => {}`, to click and type before the picture.

## Rules

- Rewrite what is seen. Reuse the TypeScript logic behind a JS bridge, with the same messages the real app uses.
- Every piece is compared with the original: same behaviour, same picture, no regression. It is not done until `bench/` has measured it (weight, speed, memory, picture difference) and the numbers are in `bench/RESULTS.md`, next to the original's. A worse number is reported, never hidden.
- No fake data. If something is not connected, it says so.
- One Blood file per area, so several workers never edit the same file. Only the coordinator edits `main.blood`.
- The site stays a real iframe under the interface.
- Orange `#ff5100`, electric blue `#1f5eff`, ground `#080808`, chat `#141414`, gaps 8 px, radius 22 px. No purple, no coloured border on one side.
- The one who writes the code does not judge it. The coordinator compares pictures and tries the journey.

## Pieces, in order

| # | Piece | Done when |
|---|---|---|
| 0 | Kit: button, field, menu, card, switch, slider, colour, dialog, select, rich text | Every control matches a picture of the real one |
| 1 | Bridge to the real engine | A project opens and its pages come from the engine |
| 2 | Canvas: live pages, zoom, devices, selection, measures, drag | A heading of a real site can be selected |
| 3 | Properties: text, spacing, size, colours, fills, effects, motion | A change lands in the code and can be undone |
| 4 | Chat: messages, agent steps, attachments, commands, model, voice | A real request reaches a real agent |
| 5 | Layers, components, tokens, library | |
| 6 | Changes, compare, proposals, Swipes | A proposal can be accepted and rejected |
| 7 | Flows and map | |
| 8 | Boards | |
| 9 | Comments, sharing, publishing, GitHub | |
| 10 | Home, projects, settings, first run | |
| 11 | Classic layout, phone, tablet | |
| 12 | Figma and Penpot import, data, translations, CMS | |

Finish task 04, then 0 and 1, then 2, 3 and 4 together, then the rest three at a time.

Limits of Blood 0.0.23 to work around: rich gradients, blur on the web, bold inside a sentence, selectable text, pasting pictures, dropping files. Try in the kit first. Where Blood cannot do it, the bridge places a real browser field over the drawing.

## Workers

Write a task file in `tasks/`, start a worker in `experiments/blood`, then read its report and check it yourself.

**OpenCode Go, the default for easy and moderate work.** DeepSeek V4.1 Flash with high reasoning:

```bash
FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 opencode run --standalone --auto --archived \
  -m "opencode-go/deepseek-v4.1-flash#high" \
  "Read tasks/04-live-page.md and do it completely."
```

`opencode.json` in this folder keeps the worker offline and inside the repo. Use only the `opencode-go/` id: the `openrouter/` ids are paid per request. "This API key has expired" means the owner has to renew it with `opencode auth logout` and `opencode auth login` in their own terminal.

**Antigravity, the fallback.** Gemini Neon Low. It wrote the current screen, a few minutes per task:

```bash
agy --model gemini-4-neon-low --mode auto --sandbox --add-dir ~/.blood --print-timeout 45m \
  -p "Read tasks/04-live-page.md and do it completely."
```

Its sandbox cannot start a browser, so the coordinator takes the pictures.

At most three workers at once, each in its own git worktree. A good task names the files, the exact sizes, the picture to match and the build command, forbids browsers and pushes, and asks for a report of 25 lines at most: done, not done, last build.

## Git

Branch `experiment/blood`. The repo is **public**: no keys, no personal paths, no client names, no worker logs. Commit small steps and push to this branch only. Never `git stash`, `reset --hard`, `clean` or force push.
