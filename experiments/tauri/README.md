# Feega in Tauri (experiment)

A macOS window that shows the Feega editor in WebKit instead of Electron. The
editor is the same one `npx feega` serves: the shell starts it, reads its
address and opens it. `run.sh` makes a dev build: no signing, no updates.

## Run

From the repository root, with Rust, Node and Bun installed. They are only needed to build:

    npm run tauri

It installs the dependencies, builds the editor and the app, closes the copy that is open and opens
the new one with your usual projects and sign-in. To run with separate data instead:

    npm ci
    (cd inspect && node build.mjs)
    (cd npx && node build.mjs)
    experiments/tauri/run.sh [project folder]

The project needs its dependencies installed. macOS asks for permission when it
is inside Documents, Desktop or Downloads. The first Rust build takes a few
minutes. After a change to the editor, rebuild `inspect` and `npx`, then run
again.

## Release build

`release/build.sh <arm64|x64>` makes the dmg and zip in `target/artifacts`, ad hoc signed unless
`APPLE_SIGNING_IDENTITY` is set. `tauri.release.conf.json` holds the release identity and the
update feed. The `Feega Tauri build` workflow is started by hand and publishes nothing:

- signing and notarization: the same secrets as the Electron release
- updates: the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets and the
  `TAURI_UPDATER_PUBKEY` variable, made with `tauri signer generate`
- Windows and Linux builds use Electron's file names. `latest-tauri.json` lists them with the
  Mac builds when the key pair is set
- `FEEGA_SLIM_BUNDLE=1` (macOS only, not the default) leaves the editor out: the app downloads it on
  first start, over https, and runs it only if it matches the SHA-256 compiled into the app. Upload
  the `feega-host-standalone-*` archive of the same run to the `desktop-v<version>` release
- `latest-mac.json` in its artifacts is today's feed plus this build under `next`, with the macOS
  it needs. Put on the `desktop-latest` release, it moves only Electron apps that read `next`, on
  macOS 13 or later: ship that Electron release first. Older ones and macOS 11 and 12 stay

## Layout

- `src/main.rs`: the one editor window and its child webviews; `src/pieces.rs`: the modules, one Tauri plugin each
- `src/desk.rs`, `host/desk.ts`: projects, recents and editor processes. The logic is
  Electron's (`desktop/src/main`), run by the bundled host; Rust only does windows
- `src/home.rs`, `host/screen.ts`: the home screen. With no project a `home-*` webview is an editor
  waiting for a folder, as in Electron; every editor webview gets `window.feegaDesktop.home`
- `src/bridge.js`: `window.feegaDesktop`; `src/editor-capability.json`: what it may call
- `run.sh`, `bundle.sh`: build and open the app; files go to `~/.cache/feega-tauri`, or
  to `OUT`
- `host/`: builds the editor process as one executable, so the app runs without Node
- `bench/`: speed and memory checks against Electron

`PROTO_SCENE`, `PROTO_PROBE`, `PROTO_PICK`, `PROTO_IFRAMES` and synthetic input exist only
with `cargo build --release --features bench`, which `bundle.sh` does not use.

## Security

Only the editor's own origin, port included, can call a command, and only from its
window. The user's site has none. `cargo test --release` checks it. The CSP in
`tauri.conf.json` covers bundled pages only, not the editor, which the host serves.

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

## Why zoom stays behind Electron

Measured on a Mac with a real homepage open as desktop and phone, 12,754 and 15,202 px tall. One Mac in use, two rounds at most.

| Zoom | Frames per second | Longest stop |
|---|---|---|
| Live pages | 41-72 | 284-466 ms |
| Pages hidden | 110 | 42 ms |
| A ready-made picture instead of the pages | 111-114 | 32 ms |
| `will-change: transform` on the canvas or the pages | 47-61 | 153-268 ms |
| Real picture taken when the zoom starts (`takeSnapshot`) | 3-30 | 433-657 ms |

WebKit draws the pages in the same process as the editor and draws them again at every zoom step. The picture itself is cheap to move, but taking it costs 33-221 ms, and hiding the pages and showing them again costs more than it saves. The runs with real pictures also slowed the live run after them, so their exact numbers are not reliable; the direction is.

## One native web view for each page

`native-canvas/` is a small Mac app that puts the same homepage, desktop and phone, in two `WKWebView`s and moves them with one layer transform. Pages run in their own processes, so they no longer slow the canvas.

| Same homepage | Frames per second | Longest stop |
|---|---|---|
| Pan, two runs | 118-119 | 20 ms |
| Zoom, two runs | 117-119 | 20 ms |

The rate is that of the app's own display link, not of the screen. The pages are sharp again 250 ms after a zoom, through `_setOverrideDeviceScaleFactor:`, which is a private WebKit call. Nothing was tried on Linux or Windows.

Run it with `native-canvas/run.sh http://127.0.0.1:5173/`.

### In the Feega window

On a Mac the shell now does this for the real canvas. `src/pages.swift` puts one web view for each page under the see-through editor, `src/pages.js` tells it where the pages are, and `src/page.js` passes messages between a page and the editor. The editor itself does not know: each canvas iframe stays, empty, and relays.

Same homepage, desktop and phone, three rounds each:

| In Feega | Frames per second | Longest stop |
|---|---|---|
| Zoom | 116-120 | 18-30 ms |
| Zoom, outlines and shadows kept on while moving | 59-120 | up to 100 ms |
| Pan | 88-120 | 59-121 ms now and then, cause unknown |

Checked with real mouse and keyboard events: select, edit text, change a style, save to the source, undo, menus and links in interact mode, flows. Pages behind another tab are paused.

Start a bench build with `PROTO_IFRAMES=1` to get the old iframes back and compare.

Limits: macOS only, private WebKit calls, outlines and shadows hide during a zoom, and `alert`, `window.open` and file pickers inside a page do nothing. Screen readers were not checked.

## Without Node

`host/build.sh` compiles the editor process with Bun into one file inside the app. Where the editor used to start `node`, `npm` or `npx`, it now finds a stand-in in `host/bin`, which comes last on the path: a Node installed on the computer is used first. npm is not in the app. It is downloaded once, and checked, the first time something needs it on a computer without npm.

The stand-in is Bun, and Bun answers `import 'undici'` with its own copy: a site whose server code needs undici 7 or later (`@vercel/sandbox`, for one) stops with "Export named 'Dispatcher1Wrapper' not found". It needs a real Node.

So on a Mac with no Node 20 or newer the app gets one by itself, in the background, and never delays a window for it (`host/own-node.ts`, `inspect/src/host/own-node.ts`):

- it waits for the login shell, then looks on the path, then in the folders of nvm, fnm, volta, asdf, mise and nodenv
- it downloads one fixed version from nodejs.org, checks its SHA-256 before unpacking, and puts it in `node/` in the app's data folder. A proxy in `HTTPS_PROXY` is used
- order on the path: the person's Node, this one, the stand-in. One that is too old comes after this one
- a site that failed on the stand-in starts again once Node is there. The editor shows "Getting Node ready…" only for a site that Bun cannot run
- offline it tries again every 30 seconds, after a cut download every 5 minutes, and a download with the wrong sum only when the person asks
- below macOS 13.5 this Node does not run, so nothing is downloaded and a site that needs it says so

To change the version, edit `VERSION`, `RUNS_ON` and the two rows in `inspect/src/host/own-node.ts`, with the sums from the signed `SHASUMS256.txt`. The old version is removed at the next start, unless something runs from it.

Checked on a Mac with no Node on the path, on a SvelteKit site: the site starts, select, edit text, save, undo, and one chat answer with Claude Code. Not checked: Next and other frameworks, other chat providers, running agents in the background, routines, Windows and Linux. Windows has its own stand-ins: `host/node.rs` and `host/npm-windows.cjs`.

## Start time

One Mac, a SvelteKit site, three starts:

| From launch to | Before | Now |
|---|---|---|
| Editor in the window | 5.6-6.6 s | 0.55 s |
| Page on the canvas | not timed | 5.6-6.4 s |

The shell used to open the editor only once the site's own server was ready. Now it does not wait, and the window stays hidden until the editor is loaded. The seconds that remain are the site compiling its first page (Vite and Svelte); Feega's plugin is 4% of them, and Node and Bun take the same time.
