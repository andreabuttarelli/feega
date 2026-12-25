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

## Bench

`bench/prepare.sh` builds the lab folder. `bench/measure.py N` runs N rounds over
`KINDS` (tauri, electron-min, electron-app), rotating the order each round. Each
kind runs twice per round: `full` (start to live canvas, frame gaps on pan and
zoom, typing) and `rest` (footprint and CPU over a 60 s rest). `FRONT=1` keeps
the window in front, `PROJECT_DIR` picks the project, `QUIET_S` and `REST_S` set
the rest lengths.

## Known limits

- WebKit has no Electron page snapshots, so page pictures are drawn in the page.
- Speed against Electron must be measured again: early numbers were taken
  before the freeze in page pictures was fixed.

Work on this shell goes to `redesign-tauri`. Editor fixes go to
`redesign-chat-first`, then get merged here.
