# Electron to Tauri: gap list

The rows below were first read on a1c1824bb; their Tauri column was updated on 2026-12-26 from the code. The editor side (project rail, "+", switching, logo menu) already works: the rows below are about the shell around it.

Paths: `E:` = `desktop/src/main/`, `T:` = `experiments/tauri/`, `W:` = `inspect/src/webview/`, `H:` = `inspect/src/host/`.
Block = blocks a first public release (Y / N / ? = product decision). "Host" = the Node/Bun editor process both apps start.

## Verified on a built app, 2026-12-26

One arm64 release build, ad-hoc signed, under a test name and identifier, on a locked screen: no real mouse, keyboard, menus bar, tray or notifications. Where this table and the older rows below disagree, this table is right. "Missing" means absent from the app.

| # | State | How it was seen, or why not |
|---|---|---|
|1|Works|Cold start to the home; relaunch reopened the last projects|
|2|Works|New product, open a folder, clone, template, sign in. Native folder picker not clicked|
|3|Works|Four projects, switching from the rail|
|4|Not checked|Spare and asleep tabs are in host/desk.ts|
|5|Not checked|Host tests only|
|6|Not checked||
|7|Works|Fixed: Dock quit saves the draft first. Logout and the menu click not tried. An npm install running at quit finishes on its own, as in Electron|
|8|Not checked|Host tests only|
|9|Not checked|Run with a bare PATH on purpose|
|10|Works|PATH held no Node; npm was fetched, projects installed, Vite ran. Other dev servers not confirmed|
|11|Works|Cloud preference and telemetry off reached the editor|
|12|Works|Second launch stayed one process|
|13|Works|Folder passed as an argument|
|14|Works|Close hid the window, second launch revealed it. Dock click needs a screen|
|15|Not checked|Needs a screen|
|16|Not checked|Needs a screen; minimum size, dark theme and About are in code|
|17|Not checked|Added later the same day. The built app accepts `immersive`; a locked screen makes no full screen, so this needs a hand|
|18|Not checked|Needs a screen|
|19|Works|Settings, Wake, Check for Updates and Cloud fired as menu items in the test build. Shortcuts need a screen|
|20|Works|Not needed: the editor draws its own menu|
|21|Works|Chat by default, Classic from the settings|
|22|Works|Settings window; a preference was saved|
|23|Works|Fixed: reopened projects showed the home without tabs, share and publish|
|24|Works|From a fake Electron folder: preferences and open folders moved, source untouched. Browser sign-ins do not move|
|25|Works|Update, cancel sign-in, sign out. OpenCloud not clicked|
|26|Works|Template, and cancel midway leaves no folder|
|27|Works|Stand-in agent only. Cancel keeps a folder that was there, emptied|
|28|Not checked|Needs a Figma account|
|29|Works|Local bare repository from home and from "+". Fixed: cancelling a hung clone never finished. `feega://open?repo=` not tried|
|30|Works|Fake server: waiting, reopen, cancel, account shown, sign out|
|31|Not checked|Chat layout has teams in the editor menu; no signed-in team tried|
|32|Not in the chat layout|See row 32 below|
|33|Not checked|Signed-in home shows the cloud projects link; not opened|
|34|Not checked|Test identifier; the real scheme not registered|
|35|Not checked||
|36|Not checked|Needs real browser data|
|37|Not checked|Needs real clicks|
|38|Not checked|Guard tests only; opening a link would use the real browser|
|39|Not checked|Guard tests only|
|40|Not checked||
|41|Works|Not needed on mac|
|42|Works|No `PROTO_` string in the product binary|
|43|Works|The host serves the editor with a CSP: inline script and outside fetch were blocked|
|44|Not checked|Native picker needs a screen|
|45|Not checked|Save panel needs a screen|
|46|Not checked|Native capture is in pages.swift|
|47|Not checked|Flow replay stored a new step picture; the path was not traced|
|48|Not checked|Added later the same day. `drop.swift` and `bridge.js` in a bare WKWebView, fed a stand-in drag: a dropped file and folder had their paths, a drag from a page none. A real drag needs a hand|
|48b|Not checked|Folders dropped on the window open as projects (T:src/drop.swift, T:host/desk.ts). Tests only, a real drag needs a hand. Windows and Linux: no dropped paths, so no folder drop|
|49|Not checked|Needs a keyboard|
|50|Not checked|Needs a click|
|51|Works|Not needed on WebKit|
|52|Not checked|macOS refused notifications to the ad-hoc test build|
|53|Not checked|Needs a screen|
|54|Not checked||
|55|Not checked|Wake window works; tray and proposal alerts need a screen|
|56|Not checked||
|57|Works|Dev server, edit and a chat turn with a stand-in agent. Real agents not run|
|58|Not checked|Helper is bundled; needs a microphone|
|59|Not checked|`node_datachannel.node` is bundled|
|60|Not checked|Needs a phone|
|61|Works|None in either app|
|62|Not checked|Built under a test identifier|
|63|Works|arm64 only: app 119 MB, dmg 49 MB, zip 41 MB. x64 not built|
|64|Not checked|Ad-hoc with hardened runtime; Developer ID and notarization not tried|
|65|Works|Local feed, throwaway key: 0.0.1 downloaded 0.0.2, restarted, signature valid|
|66|Not checked|Feed tests only. macOS 11 and 12 are no longer offered the Tauri build|
|67|Not checked|Workflow not run|
|68|Not checked||
|69|Works|`diagnostics.log` written|
|70|Missing||
|71|Missing|None in either app|
|72|Not checked|Telemetry was off|

Frame rate was not measured: a locked screen does not give a real figure.

Settled since from code and tests, without the built app: 5 (crash, restart and give-up are host tests), 8 (Electron's `pid-file.ts` sweep runs at start), 18 (window state plugin), 40 (guard tests), 56 (the hold variable is dropped, so the host holds itself). Rows 44, 45, 49 and 50 have their native code and still need a hand.

## Windows and Linux, 2026-12-27

From code and tests only: the crate type-checks for `x86_64-pc-windows-msvc` and `x86_64-unknown-linux-gnu`. Nothing was linked, installed or run there.

| Capability | Windows | Linux |
|---|---|---|
| Updates | NSIS installer in `latest-tauri.json`, installed after the editor stops | AppImage and deb in `latest-tauri.json` |
| Page guard | Editor stays on its origin, links open in the browser | Non-web addresses are refused, links in new windows open in the browser |
| Downloads, camera, dialogs from canvas pages | Not on Windows yet: WebView2 defaults apply | Not on Linux yet: WebKitGTK defaults apply |
| Crash watcher | Written | Written |
| Hang watcher | Asks to reload; cannot end a stuck process | Ends the process and reloads |
| Notification click opens its chat | Toast with a `feega://alert` link | `notify-send` 0.7.10 or newer (not Ubuntu 22.04) |
| `feega://` links | Registered by the installer | Registered by the deb. Not by the AppImage |
| Single instance, tray, window state, folder dialog | Same code as macOS or a system tool; not run | Same; folder dialog needs `zenity` or `kdialog` |
| Menu and shortcuts | In-window menu bar, laid out as on macOS; accelerators not tried with WebView2 | Same |
| Dock or taskbar badge | Not on Windows yet | Unity launchers only |
| Native canvas, board pictures, save PNG, paths of dropped files | Not on Windows yet (iframes) | Not on Linux yet (iframes) |
| Dictation | Not on Windows yet | Not on Linux yet |
| Without Node | `node.exe` and `npm` stand-ins, not run on Windows | Same `sh` stand-ins as macOS, not run |
| Signed installer | Not yet: no certificate, as Electron | Not needed |
| Moving installed Electron apps over | Not yet: `latest.yml` is not written | Not yet: `latest-linux.yml` is not written |

Architectures match what Electron ships: macOS arm64 and x64, Windows x64, Linux x64. Neither ships Windows or Linux arm64.

Needs a real machine: install, first start, update from one build to the next, every row above marked "not run" or "not tried". Needs a certificate: a Windows code signing certificate for SmartScreen.

## The structural gap

Electron's main process is about 5,000 lines of TypeScript with Node. Tauri has no Node main process: `T:src/desk.rs` runs the desk service and obeys its orders. Everything below marked "TS service" should be reused as TypeScript in a Bun sidecar (or inside the host), not rewritten in Rust. Rust keeps only OS calls.

P0 replaced the `document.title` IPC with commands and a capability built at run time for the editor's origin (T:src/desk.rs, T:src/editor-capability.json). The desk logic is Electron's TypeScript, run by the bundled Bun host (T:host/desk.ts). Line references in untouched rows predate P0.

## Shell, windows, startup

| # | Capability | Electron | Tauri | How in Tauri 2 | Block |
|---|---|---|---|---|---|
|1|Start with no project (cold launch from Finder)|E:main.ts:743-800 (reopen, first project, launch screen)|Done: the last project, else the home screen; the empty state is left for a start that fails|`app.path().app_data_dir()`; open host with `--wait-folder` (npx/src/args.ts:287)|Y|
|2|Home / launch screen (new project, open folder, recents, cloud)|E:view-preload.ts:20-47 `home`; renderer/launch-shell.ts; W:home/home.svelte.ts:36|Done: the home window is Electron's waiting editor (host/screen.ts, src/home.rs); Settings and Check for updates on it open the pane and the updater|Commands implementing `HomeBridge` (W:home/home-bridge)|Y|
|3|One view per project, switching|E:tabs.ts:192-467 (WebContentsView per tab)| Done: one editor window holds every project as a child webview, switched in place (T:src/desk.rs, T:src/main.rs) |Keep|N|
|4|Spare prewarmed host, sleeping tabs, handover|E:tabs.ts:192-290, 469-471| Partly: reopened projects stay asleep until picked, and the waiting home editor is the only spare (T:host/desk.ts) |Port into desk service|N|
|5|Host crash restart, retry, failed state|E:tabs.ts:321-343, 515-521; retries.ts|**Done (P3).** Electron's `retries.ts`; a failed project shows the launch page with why, "Try again" and a way back. No Electron-style log view (row 69 writes the file)|Restart loop; error page with log and retry|Y|
|6|Editor renderer crash / hang reload|E:editor-watch.ts; tabs.ts:391-404; main.ts:211-215, 280|**Done (P3, mac).** A dead web process reloads its page (T:src/lifecycle.rs); a hung one is logged and offers a reload (dialog not clicked in a test). Windows/Linux missing|WKWebView `webViewWebContentProcessDidTerminate`; WebView2 `ProcessFailed`|Y|
|7|Quit: flush unsaved work, bounded stop, kill tree|E:main.ts:810-822; tabs.ts:167-180, 534-537; cli-process.ts (4 s then SIGKILL)|**Done (P3)** for stop: bounded stop, group kill, no orphans after `kill -9`. A running turn outlives the app unless "Only while the editor is open" is set, as in Electron. Flush before quit waits for `home` (row 2): without it the editor holds nothing to flush. Editors save before a project closes and before menu or tray Quit (600 ms each); Dock quit and logout do not wait|Timeout + process group kill; flush command before close|Y|
|8|Orphan sweep (pids.json)|E:pid-file.ts; main.ts:135-136|**Done (P3).** Electron's `pid-file.ts` sweep|Same file in desk service|N|
|9|Login shell PATH (Homebrew, nvm, bun...)|E:login-path.ts; main.ts:717|**Done (P0).** Electron's `login-path.ts` in the desk service|Run `login-path.ts` before spawning host|Y|
|10|Node/npm check and "Install Node.js"|E:node-check.ts; main.ts:714-723|Replaced: bundled Bun stand-ins + npm download (T:host/). Not verified for Next etc. (T:README "Without Node")|Keep; test frameworks|Y (test)|
|11|Host environment (shared settings file, desktop surface, cloud, relay URL, editor port, awake, health)|E:cli-env.ts:16-35|**Done (P0)** except the awake hold (the host holds itself). Electron's `cli-env.ts`|Set the same env; rename the `ELECTRON_RUN_AS_NODE` check|Y|
|12|Single instance, focus|E:main.ts:92-95, 112-117|**Done (P3).** `tauri-plugin-single-instance`|`tauri-plugin-single-instance` (feature `deep-link`), registered first|Y (Win/Linux)|
|13|Open a folder from argv / cwd|E:main.ts:789-800; first-launch.ts|**Done (P3).** Electron's `launchCandidates`, first and second launch|argv in setup and single-instance callback|N|
|14|Close hides window, dock reopens|E:main.ts:407-413|**Done (P3).** Close hides; dock, second launch, link and tray reveal|`api.prevent_close()`, `RunEvent::Reopen`|N (Y if tray ships)|
|15|Title bar (hidden inset, traffic light position, vibrancy, Win overlay)|E:platform.ts:20-61; main.ts:138-146, 648-655; W `titlebarInset`| Done differently: transparent title bar with the title hidden; the page starts below it (T:src/chrome.rs) |`title_bar_style(Overlay)`, `traffic_light_position`, `decorum` or custom on Windows; `data-tauri-drag-region`. Recheck `native()` / page offsets|Y|
|16|Min size 900x600, dark theme, About panel, `data-platform`|E:main.ts:73-74, 118, 122; preload.ts:11-13| Done: minimum size, dark theme, About (T:src/chrome.rs, menu.rs). `platform` is still hardcoded `darwin` |`min_inner_size`, `theme(Dark)`, `PredefinedMenuItem::about`, `plugin-os`|N|
|17|Full screen state and presentation (`immersive`, `onShow`)|E:full-screen-sync.ts; tabs.ts:114-117, 522-526; W:PlayView.svelte:149-156| Done in code: `immersive` fills the one window, `fullScreen` follows it and is told for the project on screen and the next. `playing` is read from the page (T:src/pages.js). `onShow`, `onClose` and `views` have no sender in the chat layout |`set_fullscreen`, window resize events|N|
|18|Window size/position memory, multi-monitor|None in Electron (fixed 1440x900, main.ts:72)| Done: size and position remembered (tauri-plugin-window-state) |`plugin-window-state` if wanted|N|
|19|Menus and shortcuts (Settings Cmd+,, Wake, Check for Updates, Cloud toggle, trace)|E:menu.ts:9-30| Done: Settings, Wake, Updates, Cloud, Edit, View > Full Screen (T:src/menu.rs). No trace toggle (row 70) |`tauri::menu::MenuBuilder`, `on_menu_event`|Y (updates, settings)|
|20|Account menu overlay layer, logo menu, `ownsRail`|E:menu-layer.ts; main.ts:200-214| Not needed: the editor draws its own menu |-|?|
|21|Classic layout (tab bar, renderer screens)|desktop/src/renderer/; setting default is `Classic` (H:../settings.ts:223)| Decided: chat layout only |Decide: ship chat only|?|
|22|Settings page (port, reopen, auto update, cloud, editor settings)|renderer.ts:327-350; store.ts:14; main.ts:656-667| Done: settings window (T:src/menu.rs, T:src/pane) |Port page into the webview, or move rows into the editor; `plugin-store` or the same settings.json|Y|
|23|Recents, last session, reopen on launch|E:store.ts; last-session.ts; main.ts:743-762|**Done (P0).** Electron's `store.ts` and `last-session.ts`|Reuse store.ts in desk service|Y|
|24|Migration from the Electron app (settings.json, editor-settings.json, safeStorage account, app browser data)|userData `~/Library/Application Support/Feega`; account already shared in `~/.config/feega/session.json` (E:account.ts:23-26)| Done: preferences, recents and open folders are imported (T:src/migrate.rs). Browser sign-ins are not |Read the old folder once. In-app browser sign-ins and localStorage are lost: say so|Y (settings, recents)|
|25|Desk menu acts: InstallUpdate, CheckUpdates, OpenCloud, CloudHome, Store, NewProduct, cloud list, signedIn, summaries, project icons, asks (`takeAsks`/`onAsk`/`follow`)|E:main.ts:560-567, 579-628; desk.ts|Done: every act answers. OpenCloud and CloudHome open the web app, NewProduct opens home, Store says it is not in this version (no row in the chat UI calls it)|Same desk service|Y|

## Product features living in the Electron main process (TS service)

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|26|New project (templates, npm install)|E:project-creator.ts; main.ts:668-685; cli/lib/scaffold|Done in the chat flow (the product flow scaffolds and installs). The classic renderer's template screen is not ported|Desk service; catalog in `bundle.resources`|Y|
|27|New product flow with agents (looks, build, progress events)|E:new-project/*; main.ts:687-702|Done: same modules; checked with a stub agent (fallback look), not with a real one|Same; events via `emit`|Y|
|28|Figma design read / connect|E:new-project/design-read.ts; main.ts:703| Wired, not checked against Figma |Same|N|
|29|Clone a repo (URL, cloud project)|E:clone.ts; main.ts:487-504, 570-578|Done: URL clone from home, and `feega://open?repo=` asks, then clones. No progress or cancel, as in Electron|git in desk service; `plugin-dialog`|Y|
|30|Account on home: sign in/out, cancel|E:account.ts; main.ts:517-530|Done: sign in from the editor's account menu and from the home chat, sign out from the menu (fake server). The rail's account panel has no cancel, in Electron too|Reuse `H:sign-in.ts`; `plugin-opener`|Y|
|31|Teams, invites, GitHub line, team panel|E:team-api.ts; main.ts:420-485; renderer/team-home.ts| In the chat layout through the editor menu, which Tauri shows: team switch and "manage" on the web. The invite pill and team panel are in Electron's shell bar, hidden in the chat layout |Desk service or web app link|N|
|32|Marketplace / components screen|E:marketplace.ts, market-detail.ts; renderer.ts:390-570| Not in the chat layout: the only button is in Electron's `#bar`, which `launch.css` hides there, and nothing sends `DeskAct.Store` |Link to web, or move into editor|N|
|33|Cloud projects: list, open in browser, clone|E:account-projects.ts, home-projects.ts; main.ts:415-418, 482-486|Partly: cloud projects are listed and open the web app; clone from the list is not wired|Desk service|N|

## Links, sign-in return, sessions, web content

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|34|`feega://` (signin, open?repo, proposal)|E:main.ts:97-111, 505-515, 769-787; deep-link.ts; builder `protocols`|**Partly (P3).** Links handled with Electron's validation and queued until ready. Sign-in return and clone need P4; the release bundle must declare `feega` (bundle.sh reads `FEEGA_SCHEME`)|`tauri-plugin-deep-link` `plugins.deep-link.desktop.schemes`; `register_all` for dev on Win/Linux|Y|
|35|Focus app after in-app OAuth (`feega: back to the editor`)|E:cli-process.ts (`onFocus`); tabs.ts:314-320|**Done (P3).** `onFocus` reveals the window|`set_focus` on that line|N|
|36|Import browser sessions (Chrome, Safari...)|Host: H:chrome-session/; Electron only provides the app identity| Not checked. The host does the work |Test signed build|Y (test)|
|37|Sign-in inside the user's app (cookies, popups, persisted storage)|default session; docs more/apps-behind-a-login.md| Partly: persistent store; popups, dialogs and file pickers have delegates (T:src/pages.swift). Not checked by hand |`WKUIDelegate` in pages.swift: createWebView, JS panels, open panel|Y|
|38|`window.open` / external links|E:tabs.ts:363; page-guard.ts:24-30; main.ts:708-709, 725| Done: `createWebViewWith` and the guard (T:src/pages.swift, guard.rs) |`on_new_window` + `plugin-opener` (allowlisted)|Y|
|39|Navigation guard: top frame stays on editor; preview redirect back through proxy; failed loopback frame retry|E:frame-nav.ts; tabs.ts:119-124, 365-390| Done: navigation guard (T:src/pages.swift, guard.rs) |`on_navigation`; native page `decidePolicyFor` in Swift. No `webRequest` equivalent: redirect must move to the proxy or nav handler|Y (top frame guard)|
|40|Permissions (camera, mic, geolocation) and download block for previewed pages|E:page-guard.ts:11-22| Done: media and downloads decided by where they are asked from (T:src/guard.rs) |`on_download`; `requestMediaCapturePermission` delegate|Y (security)|
|41|Origin-Agent-Cluster header|E:agent-cluster.ts; main.ts:121|Not needed with native page processes (mac); needed again if iframes are used (Win/Linux)|WebView2 separates by site; check|N|
|42|Test hooks `PROTO_PROBE`, `PROTO_SCENE`, synthetic input, private IDs|none|**Done (P0).** Behind the cargo feature `bench`; the product binary has no `PROTO_` string|Delete or cfg-gate|Y|
|43|CSP / isolation|contextIsolation + sandbox on every view|**Done (P0).** Commands only for the editor's exact loopback origin and window; a page in the canvas is refused (checked native and iframe). CSP covers bundled pages only, not the editor served by the host|Capabilities scoped per window label and remote URL|Y|

## Files, capture, input

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|44|Folder dialogs|E:main.ts:488, 537, 673| Works for open (`rfd`); no create-directory |`plugin-dialog`|N|
|45|Save PNG dialog + reveal|E:save-png.ts; main.ts:325-341| Done in code: save panel and reveal (T:src/pages.swift). Not checked by hand |`plugin-dialog` save, `plugin-fs`, `plugin-opener` `revealItemInDir`|N|
|46|Page capture for board frames (`capturePage`)|E:page-shot.ts:70-110; view-preload.ts `capturePage`| Done in code: native capture (T:src/pages.swift) |`WKWebView.takeSnapshot` offscreen; WebView2 `CapturePreview` / CDP `Page.captureScreenshot`|N|
|47|Page snapshots for flow map / pages canvas (`snapPage`, read-only, no analytics)|E:page-shot.ts:112-end; analytics-hosts.ts| Done in code: native snapshot with visit counters blocked (T:src/pages.swift, guard.rs) |As 46, in a hidden webview|N (quality)|
|48|Drag and drop files; `pathOf(file)`|E:view-preload.ts `pathOf`; W:AiPanel.svelte:654, 711| Done in code: `pathOf` for dropped files (T:src/drop.swift). Picked files have no path |`disable_drag_drop_handler()` or `onDragDropEvent` for paths|Y (test)|
|49|Clipboard|E:main.ts:708; `navigator.clipboard` in W| Edit menu has copy and paste; not checked by hand |`plugin-clipboard-manager` if it fails|Y (test)|
|50|`<input type=file>` in editor|default| Open panel delegate in T:src/pages.swift; not checked by hand |-|Y (test)|
|51|`stretchesPages`|E:view-preload.ts|Not needed on WebKit; Windows needs it (T:README)|inject flag + `additional_browser_args`|N|

## Notifications, background

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|52|Agent alerts with click to chat|E:alerts.ts; main.ts:293-306; W:alerts.ts:61| Done in code (T:src/notify.swift); delivery and click not checked |`tauri-plugin-notification` >= 2.6.0 (2026-10-10) reports desktop clicks via `onAction`; macOS click support not confirmed|Y|
|53|Dock badge|E:dock-badge.ts; main.ts:293| Done in code (T:src/notify.rs) |`set_badge_count` (Windows: `set_overlay_icon`, not confirmed)|N|
|54|Page-problem daily report nudge (`report`)|E:desktop-report.ts; main.ts:307-317, 343-348| Done in code (T:src/alerts.js, T:host/system.ts) |desk service + notification|N|
|55|Proposal alerts, tray, wake settings window|E:proposal-alerts.ts, tray.ts, tray-model.ts, wake-*.ts; main.ts:350-405| Done in code: tray, proposal alerts, wake window (T:src/tray.rs, T:host/system.ts) |`tauri::tray::TrayIconBuilder`; second window for wake-settings.html|N (documented in proactive-agents.md, so ? )|
|56|Keep awake while agents run|E:awake-blocker.ts| Done in code: the host holds itself awake (`hostEnv` drops the hold variable) |env + `keepawake` crate, or nothing|N|

## Editor features that depend on the packaged host

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|57|Dev server start, git panel, AI chat, detached runs, MCP|Host; `process.execPath` as Node|Partly: works for SvelteKit + Claude Code (T:README). Other frameworks, providers, background runs, routines unchecked. Stand-ins are `sh`|Test matrix; Windows stand-ins|Y|
|58|Voice (mic, Apple speech helper)|cli-env.ts `FEEGA_DICTATION_APP`; extraResources `native/dictation`; entitlement audio-input| Done in code: helper bundled and signed, mic usage string (T:release/build.sh). Not checked with a microphone |Bundle helper, `NSMicrophoneUsageDescription`, entitlement|Y|
|59|Share links P2P (`node-datachannel`)|scripts/after-pack.cjs stageFor| Done: `node_datachannel.node` is in the built app; a link not tried |Call `stageFor` in host build|N|
|60|Phone pairing, phone server|Host H:phone/|Not checked (host). macOS local network / firewall prompt for new binary|test|N|
|61|Terminal|none in the desktop app (no pty)|same|-|N|

## Release engineering

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|62|Product identity|`app.feega.desktop`, `Feega`, version from tag (builder config; workflow)| Done: release config carries the product identity (T:tauri.release.conf.json) |Same identifier and name, real icons (only one PNG)|Y|
|63|Installers: dmg+zip arm64/x64, NSIS exe, AppImage, deb, fixed names|electron-builder.config.cjs; names used by landing links.ts:17-28, src/lib/desktop-downloads.ts, install.sh| Done for mac arm64; x64 not built. No Windows or Linux |Tauri CLI `bundle.targets`, `externalBin`/`resources` for host; `--target` for swiftc and bun; rename artifacts|Y|
|64|Signing, hardened runtime, notarization|workflow "Import the Developer ID certificate"; entitlements.mac.plist| Ad-hoc with hardened runtime tried; Developer ID and notarization not tried |`bundle.macOS.entitlements`, `APPLE_*` env; sign the Bun host and dictation app with JIT entitlements; Windows `signCommand` (Electron Windows is unsigned today)|Y (mac)|
|65|Auto update (check 10 s + 6 h, off switch, restart panel, apply on quit)|E:updates/*; main.ts:249-262, 818| Done: T:src/update.rs, checked with a local feed |`tauri-plugin-updater`, new signing keypair, `latest.json`|Y|
|66|Updating existing Electron installs into Tauri|mac: latest-mac.json + zip, requires codesign id `app.feega.desktop` (E:updates/controller.ts, darwin-io.ts). Win/Linux: electron-updater reads latest.yml / latest-linux.yml| Done for mac: `latest-mac.json` `next` entry (T:README.md). Not for Windows or Linux |Publish the Tauri build once in the old feed formats. mac looks compatible if id and .app zip match; Win/Linux not established|Y|
|67|Release workflow and gates|.github/workflows/desktop-release.yml; scripts/verify-release.sh; scripts/release-skips.test.ts| Written (.github/workflows/tauri-build.yml), not run |New Tauri job keeping `release-v*` gates and `desktop-latest`|Y|
|68|Dev identity / icons scripts|scripts/dev-identity.mjs, make-icons.cjs| `icons/icon.png` committed; no dev identity script |`tauri icon`|N|

## Diagnostics, telemetry

| # | Capability | Electron | Tauri | How | Block |
|---|---|---|---|---|---|
|69|Local log `~/Library/Logs/Feega/diagnostics.log` (crashes, stalls, sleep, editor errors, stuck clicks)|E:diagnostics.ts, trace-log.ts, editor-faults.ts, click-watch.ts, clicks-heard.ts|**Partly (P3).** Same file and line format as Electron, written by the desk service: host exits, health, editor gone or stuck. Electron's editor errors, stuck clicks, sleep lines are not ported|`tauri-plugin-log` + forward console errors|Y (support)|
|70|Trace recording|E:diagnostics.ts:39-55| Missing: Electron records Chromium's `contentTracing` from a hidden shortcut, which WebKit does not have |Web Inspector / none|N|
|71|Remote crash reporting|none|none|-|N|
|72|Telemetry|Host only (`surface=desktop`), legacy opt-out adoption (main.ts:131-133)|Host runs; surface wrong (row 11); old opt-out not carried (row 24)|fix with 11 and 24|Y (opt-out)|

## preload bridges and who reads them

`window.feegaDesktop` (E:view-preload.ts:49-79), type at W:host.ts:73-75.

| Member | Reader | Tauri |
|---|---|---|
|home|W:home/home.svelte.ts|Done|
|desk|W:desk-state.svelte.ts|Done|
|ownsRail, onLogoMenu|W:App.svelte|not set (editor draws the rail)|
|stretchesPages|W:CanvasShell.svelte|not set|
|usage|W:App.svelte|missing|
|pathOf|W:AiPanel.svelte|Done for dropped files|
|show, clear, onOpen, report|W:alerts.ts, App.svelte|Done|
|capturePage, snapPage, savePng, reveal|W:App.svelte, PagesCanvas.svelte|Done|
|immersive|W:PlayView.svelte|Done|
|playing|W:PlayView.svelte|not set: read from the page|
|openSettings|W:App.svelte|not set: Settings is a menu item and a home call|
|views, onShow, onClose|W:App.svelte|not set: no sender in the chat layout; `views` would also make the editor hide its own tab row|

`window.feega` (E:preload.ts) is read only by desktop/src/renderer. `window.feegaWake` (E:wake-preload.ts) by renderer/wake-settings.html. All absent in Tauri.

## macOS-only parts of experiments/tauri

| Part | Depends on | Windows (WebView2) | Linux (WebKitGTK) |
|---|---|---|---|
|`src/pages.swift` (native canvas: one WKWebView per page under a transparent editor)|AppKit, layer transforms, `NSEvent` monitor and re-dispatch, private `_setOverrideDeviceScaleFactor:`, `_setWindowOcclusionDetectionEnabled:`, KVC `drawsBackground`|Start with iframes (Chromium has site isolation like Electron). Native pages would need child webviews + CDP, not needed first|Start with iframes. Speed unknown; no native plan|
|`src/pages.js`, `page.js`|`window.webkit.messageHandlers`|Skip attach; iframes are the default path of the editor|Same|
|`build.rs`|swiftc, xcrun, WebKit/AppKit links, always runs|cfg-gate|cfg-gate|
|`Cargo.toml`|objc2, objc2-foundation unconditional|target-specific deps|same|
|`main.rs:91-166` (120 Hz private `_features`, CGEvent input)|objc, CoreGraphics|`--deadline-to-synchronize-surfaces=0`, `stretchesPages`; drop input code|label change only|
|`main.rs:204` `data_store_identifier`|macOS 14+|`data_directory`|`data_directory`|
|`desk.rs:208` `open`; `:67` platform `darwin`|macOS|`plugin-opener`|`plugin-opener`|
|`host/*` (`sh` stand-ins, shasum, codesign; `npx/dist/changelog` etc.)|zsh, sh|`.cmd`/exe stand-ins, `feega-host.exe`|sh works; drop codesign|
|`bundle.sh`, `run.sh`, `bench/*`, `native-canvas/`|macOS|Tauri CLI|Tauri CLI|
|Window behaviour (hide/show swap, focus)|tuned on mac|check flicker; WebView2 runtime install (`bundle.windows.webviewInstallMode`)|AppImage/deb webkit2gtk-4.1 dependency|

The native canvas is macOS only and relies on private WebKit calls (no App Store; can break with a macOS update). Without it the mac zoom is 41-72 fps (T:README).

## Proposed split, ordered by what blocks release

Phase 0 (one agent, alone, everything else depends on it)

**P0. Bridge and desk service.** Replace title IPC with commands + capabilities; inject a full `window.feegaDesktop` from one file; run the desk logic as a TS sidecar reusing `desktop/src/main` modules; drop PROTO_ env from the product path; move out of `experiments/`. Decide chat-only (rows 20, 21).
Files: `T:src/{main.rs,desk.rs,desk.js}`, new `T:capabilities/`, `tauri.conf.json`, new service dir, `T:host/`. Rows 25, 42, 43.

Phase 1 (parallel after P0, blockers)

**P1. Release pipeline** (can start before P0): identity, icons, targets, host as resource, signing, notarization, mac arm64+x64. Files: `tauri.conf.json`, `build.rs`, `bundle.sh`, `host/build.sh`, new workflow, entitlements, `scripts/verify-release.sh`. Rows 58 (plist/entitlement/helper), 59, 62-64, 67.
**P2. Updates and migration.** updater plugin, one-time bridge through the Electron feeds, import old settings/recents/opt-out. Files: new `T:src/update.rs`, migration module, manifest scripts, `desktop/scripts/mac-manifest.cjs`. Rows 24, 65, 66. Needs P1 artifacts to finish.
**P3. Launch and project lifecycle.** cold start, PATH, host env, recents/session, restart and quit, single instance, deep links, logs. Files: new `T:src/{lifecycle.rs,links.rs,log.rs}`, service; reuse login-path, cli-env, store, deep-link. Rows 1, 5-9, 11-13, 23, 34, 35, 69.
**P4. Home, new project, clone, account.** Files: service modules from `project-creator.ts`, `new-project/`, `clone.ts`, `account.ts`; `home` bridge. Rows 2, 26-30.
**P5. Web content safety and behaviour.** Files: `T:src/pages.swift`, `page.js`, new `T:src/guard.rs`. Rows 37-40.
**P6. Window chrome, menus, settings.** Files: new `T:src/{chrome.rs,menu.rs}`, settings UI (W or renderer). Rows 15, 16, 19, 22.
**P7. Alerts, badge, tray, wake, reports.** Files: new `T:src/notify.rs`, `tray.rs`, service. Rows 52-55 (only 52 blocks).
**P8. Verification pass** on the signed build: drag and drop, clipboard, file inputs, browser-session import, Next/other frameworks, agents, phone. Rows 10, 36, 48-50, 57, 60.

Phase 2 (not blocking)

**P9. Files and capture.** save/reveal/pathOf, `capturePage`/`snapPage`. New `T:src/capture.rs`, pages.swift. Rows 45-47.
**P10. Teams, marketplace, cloud, Figma.** Rows 28, 31-33.
**P11. Windows.** Decide if the first release is mac only. cfg-gating, stand-ins, WebView2, NSIS, updater bridge.
**P12. Linux.** As P11 with AppImage/deb.

The current Electron release ships Windows and Linux and the site links them. A mac-only Tauri release must keep the Electron jobs for those two.

## Not established

- Anything marked "Not checked" above.
- Whether macOS notification clicks work in notification plugin 2.6.0.
- Whether a Tauri NSIS installer / AppImage is accepted by installed electron-updater clients.
- Whether a Bun-compiled host passes notarization with hardened runtime.
- Performance against Electron (T:README says it must be measured again).
