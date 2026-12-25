# Feega in Tauri (experiment)

A macOS window that shows the Feega editor in WebKit instead of Electron. The
editor is the same one `npx feega` serves: the shell starts it, reads its
address and opens it. Not a release build: no signing, no updates, no menus.

## Run

From the repository root, with Rust and Node installed:

    npm ci
    (cd inspect && node build.mjs)
    (cd npx && node build.mjs)
    experiments/tauri/run.sh <project folder>

The project needs its dependencies installed. macOS asks for permission when it
is inside Documents, Desktop or Downloads. The first Rust build takes a few
minutes. After a change to the editor, rebuild `inspect` and `npx`, then run
again.

## Layout

- `src/main.rs`: the window, the editor process, and the hooks the bench uses
- `run.sh`, `bundle.sh`: build and open the app; files go to `~/.cache/feega-tauri`, or
  to `OUT`
- `bench/`: speed and memory checks against Electron

`PROTO_SCENE` and `PROTO_PROBE` run a local script inside the window. They are
for the bench only and must not reach a real app.

## Known limits

- WebKit has no Electron page snapshots, so page pictures are drawn in the page.
- Speed against Electron must be measured again: early numbers were taken
  before the freeze in page pictures was fixed.

Work on this shell goes to `redesign-tauri`. Editor fixes go to
`redesign-chat-first`, then get merged here.

## Screen rate and zoom

- macOS: WebKit caps pages at 60 frames a second. `follow_screen_rate` turns that cap off, so a
  120 Hz screen gets 120. It uses a private WebKit setting and does nothing where it is missing.
- Windows (not tested): WebView2 is Chromium, so it needs what Electron has: the browser argument
  `--deadline-to-synchronize-surfaces=0` and `stretchesPages: true` on `window.feegaDesktop`.
- Linux (not tested): WebKitGTK gets the label change only.
