# PARITY — the desktop app, and where Blood stands

Read from the sources on 27/12/2026. Real-app paths are repo-relative. State is judged only in `experiments/blood`: `feega/src`, `feega/web`, `desktop/src`.

- **done** — traced end to end: drawn control → engine message or host bridge → Blood state → reply → redraw.
- **partial** — UI, state or part of the path exists, but the user cannot complete the action (unwired, unreachable, read-only, placeholder).
- **missing** — no Blood implementation.

Notes:

- `start.blood` + `area-start.js` drive home, first run, welcome, profile, support, notices and start settings; many start actions still end in a not-connected line.
- `tree.blood` pages, components and library UI is unreachable: only its layer strip is mounted. `add.blood` is reachable from the dock plus but cannot insert.
- `doc.blood` (CMS studio/collections/markdown entries) is mounted by `panels.blood` but nothing opens `doc.open`; every CMS row is at most partial.
- `boards.blood`, `data.blood`, `tabs.blood`, `chatwin.blood`, `plus.blood`, `system.blood`, `server.blood`, `pagelist.blood`, `collab.blood`, `crew.blood`, `welcome.blood`, `history.blood` are stubs. No Blood file exists for Boards, Data, dashboards, design tokens, publish list, translations or CMS workflow.
- `changes.blood`, `comments.blood`, `checks.blood`, `flows*.blood`, `git.blood`, `imports.blood`, `rail.blood`, `share.blood`, `sheet.blood`, `inspector.blood`, `talk.blood` are substantial and wired over the WebSocket engine.
- `desktop/` is a Tauri 2 shell: picks a folder (argv or dialog), serves the built UI, spawns `npx/dist/cli.cjs`, stops it on exit. No native menu, tray, updates, notifications, deep links, tabs or safeStorage.
- Blood reaches an already-running engine over WebSocket; disconnected paths say so.

## Shell

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See the left rail with Feega mark, project tile, add, phone and account | rail at far left | `inspect/src/webview/App.svelte`, `ModeRail.svelte`, `SideRail.svelte` | partial — draws; project tile and add inert — `feega/src/left.blood`, `rail.blood` |
| Show the current project name and initials | tile and chat header | `ChatHeader.svelte`, `SideRail.svelte` | done — `feega/src/left.blood`, `talk.blood` |
| Open the logo menu (settings, plan, agent, sign-in, plugins, memory, apps, routines, what's new, help, shortcuts, feedback) | click Feega mark | `LogoMenu.svelte`, `FeegaMenu.svelte` | partial — root and pages open; connect agent, memory, apps, routines, plugins only close — `feega/src/rail.blood`, `feega/web/area-rail.js` |
| Logo menu settings subpages: groups, boolean switch, choice submenu, text field, version | settings group/choice/text pages | `LogoMenu.svelte`, `FeegaSettings.svelte`, `inspect/src/settings.ts` | done — `feega/src/rail.blood`, `feega/web/area-rail.js` |
| Logo menu account / sign-in / sign-out / team / cloud / GitHub / carry / support rows | account hub and row labels | `LogoMenu.svelte`, `FeegaMenu.svelte` | partial — hub works; member list, profile save/delete, push/Telegram, invite link say not connected — `feega/src/rail.blood`, `feega/web/area-rail.js` |
| Logo menu what's new, help, shortcuts, tell us something | external links and shortcuts page | `LogoMenu.svelte`, `shortcuts-list.ts` | partial — links work; shortcuts list is old 8 rows, not 15 — `feega/src/rail.blood` |
| Logo menu show the folder / close this project / updates row | project actions and updates status | `LogoMenu.svelte` | missing — — |
| Switch editor place / mode from the rail (Design, Content, Data, Flows, Boards) | rail mode buttons | `ModeRail.svelte`, `editor-mode.ts`, `app-mode.ts` | missing — — |
| Working / waiting / news badges on rail modes and pins | badges and pinned places | `ModeRail.svelte`, `nav-pins.ts`, `agent-status.ts` | missing — — |
| Hide / show the side rail | ⌘. or side toggle | `SideToggle.svelte`, `App.svelte` | missing — — |
| Switch project from the project menu (open, recent, cloud, new, search, status) | project tile / ⇧⌘O dropdown | `ProjectMenu.svelte`, `ProjectDropdown.svelte`, `project-menu.ts` | partial — current project, open folder, cloud, new, clone; no recent/search/status — `feega/src/start.blood`, `area-start.js` |
| Work-tab strip: page, views, add, search/pick entries, recent closed, close/reopen | top tab bar | `WorkTabs.svelte`, `TabBar.svelte`, `ScrollTabs.svelte`, `tab-bar.ts` | missing — `feega/src/tabs.blood` (stub) |
| Tab context menu: split right/below, duplicate, pin, detach, close others, reopen | right-click a tab | `WorkTabs.svelte`, `TabActions.svelte` | missing — — |
| Navigate back / forward / reload in the open view | tab actions and shortcuts | `TabActions.svelte`, `WorkTabs.svelte` | partial — play bar only — `feega/src/page.blood`, `feega/web/embeds.js` |
| Drag tabs to reorder, scroll overflow tabs | drag and tab scroll | `WorkTabs.svelte`, `tab-scroll.ts` | missing — — |
| Show engine/connection state | "engine not connected" | `App.svelte`, `host.ts` | done — `feega/src/right.blood`, `talk.blood`, `feega/web/engine.js` |
| Show project name and branch chip in the chat header | project and branch pill | `ChatHeader.svelte`, `FeegoBranches.svelte` | done — `feega/src/talk.blood`, `git.blood`, `area-git.js` |
| Toggle the chat column | panel button in header | `ChatColumn.svelte`, `ChatHeader.svelte` | done — `feega/src/talk.blood`, `right.blood` |
| Multiple / expanded / floating chat windows | open chats beside/as separate windows | `ChatWindows.svelte`, `ChatWindow.svelte`, `ExpandedChats.svelte`, `chat-layout.ts`, `chat-float.ts` | missing — `feega/src/chatwin.blood` (stub) |
| Hide / show the right bar | ⌘\\ or controls toggle | `right-bar.ts`, `App.svelte` | missing — — |
| Resize panes and restore pane layout | drag edges, double-click reset | `pane-layout.ts`, `PaneHead.svelte` | missing — — |
| Switch chat-first / classic layout | layout setting | `App.svelte`, `chat-layout.ts`, `settings-state.svelte.ts` | partial — setting row only; no classic layout — `feega/src/rail.blood` |
| Open a page from the top-bar page pill (static routes) | page pill route drop-down | `PageAddress.svelte`, `PageMenu.svelte` | done — `feega/src/right.blood` |
| Read page title / route in top bar for dynamic routes | title and editable address | `PageAddress.svelte`, `page-title.ts` | partial — title from route slug; no editable address — `feega/src/right.blood` |
| Live / stale status strip and work heading | LiveStrip and work header | `LiveStrip.svelte`, `App.svelte` | missing — — |
| Document tab (editable markdown page) | document view in work area | `DocumentTab.svelte` | partial — markdown block editor inside CMS pane, unreachable as tab — `feega/src/doc.blood` |
| Web app chrome: app shell, nav, collection menus | web dashboard shell adapted | `src/routes/app/+layout.svelte`, `AppShell.svelte`, `AppHead.svelte` | missing — — |
| Work tabs: app flows, changes, plus menu | tab strip | `WorkTabs.svelte`, `ChangesTab.svelte`, `FlowsTab.svelte` | partial — flows and changes tabs; plus inert — `feega/src/flows_ui.blood`, `changes.blood` |
| Menus close on outside click / Escape | logo menu, project dropdown, popovers | `open-panels.ts`, `escape-layer.ts` | partial — rail, git, changes, flows, imports, comments handle Escape; several overlays do not — `feega/src/rail.blood`, `git.blood`, `main.blood` |

## Canvas

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See the live page in device frames on the stage | page iframe per frame | `AppFrame.svelte`, `CanvasShell.svelte` | done — `feega/src/right.blood`, `feega/web/embeds.js`, `engine.js` |
| Size the Desktop frame to the page's real height | bridge reports document height | `page-height.ts`, `CanvasShell.svelte`, `AppFrame.svelte` | done — `feega/src/engine.blood`, `feega/web/embeds.js`, `area-checks.js` |
| Pan canvas: drag, wheel, shift+wheel, two-finger move | grab, wheel pan, touch drag | `CanvasShell.svelte`, `canvas-touch.ts`, `canvas-geometry.ts` | done — `feega/src/right.blood`, `feega/web/embeds.js` |
| Zoom around pointer with ctrl/cmd+wheel | wheel + cmd/ctrl | `canvas-pinch.ts`, `page-wheel.ts` | done — `feega/src/right.blood`, `feega/web/embeds.js` |
| Zoom with trackpad pinch / gesture and touch pinch | gesture and two-finger touch | `pinch.ts`, `canvas-pinch.ts`, `canvas-touch.ts` | done — `feega/web/embeds.js` |
| Zoom with cmd/ctrl +, -, 0 and fit | keyboard zoom; 0 fits | `canvas-view.ts`, `zoom-hold.ts` | done — `feega/web/embeds.js`, `feega/src/main.blood` |
| Zoom buttons, percentage, fit in canvas HUD | zoom controls in canvas bar | `canvas-view.ts`, `CanvasShell.svelte` | missing — — |
| Switch canvas tool: hand, edit/design, interact, layers | tool dock buttons | `editor-mode.ts`, `App.svelte` | done — `feega/src/right.blood`, `place.blood` |
| Toggle play/preview (use the page for real) | dock play / page mode switch | `PageModeSwitch.svelte`, `PlayView.svelte`, `page-mode.ts` | done — `feega/src/right.blood`, `page.blood`, `feega/web/embeds.js` |
| Play bar: back, forward, reload, browser, full screen, stop | play toolbar | `PlayView.svelte`, `PreviewBar.svelte` | partial — actions wired; device pill inert — `feega/src/page.blood`, `feega/web/embeds.js` |
| Add another device frame (Tablet, Desktop XL) | device menu adds frames | `DeviceBar.svelte`, `sizes.ts`, `DeviceChrome.svelte` | partial — Tablet/XL placeholders and close; no presets — `feega/src/views.blood`, `right.blood` |
| Change device size / width / rotate | width field, presets, rotate | `DeviceBar.svelte`, `sizes.ts` | missing — — |
| Remove / arrange frames, drag frame edges | stage handles, reorder/resize | `PagesCanvas.svelte`, `canvas-live.ts` | partial — add/remove extras only — `feega/src/views.blood` |
| Switch breakpoint / breakpoint bar | breakpoint bar above frame | `BreakpointBar.svelte`, `host/breakpoints.ts` | missing — — |
| Switch page scheme / theme | SchemeToggle menu | `SchemeToggle.svelte`, `theme-pick.ts` | missing — — |
| Switch page state (hover, focus, active, forced) | PageStateSwitch, ForcedStateFrame | `PageStateSwitch.svelte`, `ForcedStateFrame.svelte`, `page-states.ts` | missing — — |
| Show / switch page variants band | VariantBand on stage | `VariantBand.svelte`, `host/variant-page.ts`, `page-variant-menu.ts` | missing — — |
| Edit route / search pages / parameter chips / example values / 404 / error page | PageAddress path, params, samples | `PageAddress.svelte`, `SampleMenu.svelte`, `params-bar.ts`, `sample-values.ts` | partial — route menu switches static routes; no editable path/params — `feega/src/right.blood` |
| Add a route from the address bar | enter a new path | `PageAddress.svelte`, `app-address.ts` | partial — new-page form exists in tree, unreachable — `feega/src/tree.blood` |
| Page menu (more page options, ask agents, delete, frame options) | PageMenu / page more button | `PageMenu.svelte`, `pages-menu.svelte.ts` | partial — route list only — `feega/src/right.blood` |
| Show hover outline before selecting | PickBox on hover | `PickBox.svelte`, `selection.ts` | done — `feega/src/right.blood`, `feega/web/embeds.js` |
| Show selection breadcrumb label | PickTags / Breadcrumb | `PickTags.svelte`, `Breadcrumb.svelte` | done — `feega/src/right.blood` |
| Spacing bars / section labels / translation badge / missing font / impact label | overlays on live page | `SpacingBars.svelte`, `SectionLabels.svelte`, `TranslationBadge.svelte`, `MissingFont.svelte`, `ImpactLabel.svelte` | missing — — |
| Element tabs (HTML / source / props) around selection | ElementTabs | `ElementTabs.svelte`, `source-info.ts` | missing — — |
| Structure menu: wrap, reorder, duplicate, delete, retag | context/structure menu on selection | `StructureMenu.svelte`, `structure-menu.ts` | partial — duplicate, delete, retag in sheet; no wrap/reorder menu — `feega/src/sheet.blood`, `inspector.blood` |
| Preview an edit before applying ("this element only", cancel) | PreviewBar and preview gate | `PreviewBar.svelte`, `preview-gate.ts`, `preview-load.ts` | partial — preview notices only; no apply/cancel bar — `feega/src/inspector.blood`, `area-inspector.js` |
| Live reload / updating picture / stale page state | LiveStrip and page reload status | `LiveStrip.svelte`, `canvas-live.ts`, `canvas-stale.ts` | partial — selection refresh only; no reload/stale indicator — `feega/web/area-inspector.js`, `embeds.js` |
| Agent and peer collaboration on canvas: cursors, flash, follow, avatars | AgentCursors, AgentFlash, FollowPill/Ask, PeerLayer/Avatars | `AgentCursors.svelte`, `AgentFlash.svelte`, `FollowPill.svelte`, `FollowAsk.svelte`, `PeerLayer.svelte`, `PeerAvatars.svelte` | missing — — |
| Plugin overlay and plugin popovers on canvas | PluginOverlay / PluginPopover | `PluginOverlay.svelte`, `PluginPopover.svelte` | missing — — |
| Drag elements: flick/pan inertia, snapping | canvas flick and snap | `canvas-flick.ts`, `snap.ts` | missing — — |
| Drag and drop to reorder / insert on page | insert-drop and structure targets | `insert-drop.ts`, `structure-menu.ts` | missing — — |
| Double-click text to edit in place | double-click edit on live page | `double-click-edit.ts`, `in-page.ts` | missing — — |
| Take page snapshots / frame capture | page snapshot, canvas shot | `page-snapshot.ts`, `canvas-shot.ts`, `canvas-capture.ts` | missing — — |
| Sync selection with the code editor (VS Code) | selection-sync host | `host/selection-sync.ts` | partial — sends selected and open-source — `feega/web/area-inspector.js`, `sheet.blood` |
| Stage states: engine off, live page, dots canvas | canvas empty/loading/connected states | `CanvasShell.svelte`, `AppFrame.svelte` | done — `feega/src/right.blood`, `feega/web/embeds.js` |
| Device label / active frame outline / add placeholders | stage labels and add buttons | `DeviceBar.svelte`, `PagesCanvas.svelte` | done — `feega/src/right.blood`, `views.blood` |
| Checks frame context menu: height, tablet/phone view, delete | frame plus menu | `PageMenu.svelte`, `ChecksMenu.svelte` | partial — height works; tablet/phone/delete say not connected — `feega/src/checks.blood`, `area-checks.js` |

## Selection

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Click an element on the live page to select it | click in edit mode via page bridge | `selection.ts`, `page-bridge.ts` | done — `feega/web/embeds.js`, `area-inspector.js`, `feega/src/right.blood` |
| See selected element outlined with name/crumbs | PickBox and label | `PickBox.svelte`, `PickTags.svelte` | done — `feega/src/right.blood` |
| Clear selection with Escape or empty stage click | Escape / pointer down | `selection.ts`, `escape-layer.ts` | done — `feega/src/main.blood`, `right.blood` |
| Hover highlight and cursor preview | hover pick box | `selection.ts`, `PickBox.svelte` | done — `feega/web/embeds.js`, `feega/src/right.blood` |
| Walk parents/children from selection (breadcrumb, pick tags) | click crumbs and tags | `Breadcrumb.svelte`, `PickTags.svelte` | partial — crumbs drawn, taps inert — `feega/src/sheet.blood` |
| Cycle overlapping / nested elements (depth select) | repeated click / modifier | `selection.ts`, `focus.ts` | missing — — |
| Multi-select several elements | shift-click, selection list, multi-props | `selection-keys.ts`, `multi-props.ts` | missing — — |
| Select from the Layers tree | click layer row | `LayersTree.svelte`, `layer-state.ts` | done — `feega/src/tree.blood`, `feega/web/embeds.js` |
| Select component instance vs main; select all instances | component selection / handles | `ComponentArea.svelte`, `component-mount.ts` | missing — — |
| Skip / enter locked or hidden layers while picking | focus/selection keys | `selection-keys.ts`, `focus.ts` | missing — — |
| Select via keyboard (Tab, arrows) | selection keys | `selection-keys.ts` | missing — — |
| Selection follows agent / reveal element | FollowPill, agent focus | `agent-focus.svelte.ts`, `FollowPill.svelte`, `agent-place.ts` | missing — — |
| Copy / paste / duplicate / delete via keys and menu | selection keys, StructureMenu | `selection-keys.ts`, `StructureMenu.svelte` | partial — duplicate/delete in sheet; no keys/copy/paste — `feega/src/sheet.blood` |
| Edit selected text inline | double-click text editing | `double-click-edit.ts` | partial — sheet text field; no inline page editing — `feega/src/sheet.blood` |
| Select element for commenting on a page | comment target mode | `comments.ts`, `snapshot-target.ts` | partial — dock uses current pick; no comment pick mode — `feega/src/comments.blood`, `right.blood` |
| Selection state in tools: hand/interact clear, probe slot mapping | canvas pointer/tool state | `selection.ts`, `editor-mode.ts` | done — `feega/src/main.blood`, `right.blood`, `feega/web/embeds.js` |

## Properties

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Show properties inspector for selected element | right inspector in edit mode | `Properties.svelte`, `PropFields.svelte` | done — `feega/src/sheet.blood`, `inspector.blood`, `area-inspector.js` |
| Edit element text | text field / content | `Properties.svelte`, `Field.svelte` | done — `feega/src/sheet.blood`, `inspector.blood` |
| Edit width / height / min / max sizes | size fields | `PropFields.svelte`, `units.ts` | done — `feega/src/inspector.blood` |
| Edit spacing: margin, padding, gaps | spacing fields | `PropFields.svelte`, `PropRow.svelte` | done — `feega/src/inspector.blood` |
| Edit position / offsets | offset box | `Properties.svelte` | done — `feega/src/inspector.blood` |
| Edit layout: display, flex/grid, align, justify | property rows | `Properties.svelte`, `prop-widgets.ts` | done — `feega/src/inspector.blood` |
| Edit typography: font, size, weight, line-height, letter-spacing, align, colour | typography rows | `PropFields.svelte`, `FontPicker.svelte` | done — font family text, weight, size, line, spacing, align, colour — `feega/src/inspector.blood` |
| Edit radius | radius field | `PropFields.svelte` | done — `feega/src/inspector.blood` |
| Edit fills: solid/gradient, image URL/upload, size, repeat, position | FillList, ColorPicker, fills | `FillList.svelte`, `ColorPicker.svelte`, `fills.ts` | partial — solid swatches/tokens and background-image text; no upload/gradient/size/repeat/position — `feega/src/inspector.blood` |
| Edit shadows/drop shadow/inner/text shadow/effects | ShadowList | `ShadowList.svelte`, `shadows.ts` | partial — one drop/text shadow and opacity; no inner/multiple list — `feega/src/inspector.blood` |
| Edit opacity, transforms, filters, backgrounds | property rows | `Properties.svelte` | done — opacity, translate/rotate/scale, filter/backdrop, blend, background-image — `feega/src/inspector.blood` |
| Edit classes / Tailwind / CSS rules | ClassesSection, class view | `ClassesSection.svelte`, `classes-state.svelte.ts`, `class-view.ts` | partial — class list and element/class scope; no class/Tailwind rule editor — `feega/src/inspector.blood` |
| Edit attributes (src, alt, href, data, replace image) | Attributes section | `Attributes.svelte`, `attribute-fields.ts` | done — editable attributes send attribute message — `feega/src/inspector.blood`, `area-inspector.js` |
| Edit links/interactions (target, new tab, same page) | Interactions section | `Interactions.svelte`, `wiring-state.svelte.ts` | missing — — |
| Manage state styles (normal/hover/focus/active) | StateSwitch, override dots | `StateSwitch.svelte`, `PropRow.svelte` | partial — State row shows styled count, control inert — `feega/src/inspector.blood` |
| Edit variants (create, styles, locks) | VariantsSection | `VariantsSection.svelte`, `variants-section.ts` | missing — — |
| Edit motion (trigger, delay, duration, replay) | MotionSection | `MotionSection.svelte`, `motion-state.svelte.ts`, `motion-section.ts` | partial — trigger/duration/delay/easing; no replay/timeline — `feega/src/inspector.blood`, `area-inspector.js` |
| Edit animations / timeline / easing curves | AnimationsSection, EasingEditor | `AnimationsSection.svelte`, `EasingEditor.svelte`, `motion-timeline.ts`, `motion-curves.ts` | missing — — |
| Edit component props and params | ComponentProps / ComponentParams | `ComponentProps.svelte`, `ComponentParams.svelte`, `component-props.ts` | missing — — |
| Edit plugin sections in inspector | PluginSections | `PluginSections.svelte` | missing — — |
| Edit wiring / variables / data bindings | wiring controls and env values | `wiring-state.svelte.ts`, `prop-env.ts`, `wiring-view.ts` | missing — — |
| Replace / choose fonts (and load project fonts) | FontPicker, fonts | `FontPicker.svelte`, `fonts.ts` | partial — font-family text field; palette fonts parsed not shown — `feega/src/inspector.blood` |
| Copy / paste / reset property values to normal | property actions | `PropRow.svelte`, `normal-value.ts` | missing — — |
| Edit several selected elements at once | multi-props | `multi-props.ts`, `prop-edit.ts` | missing — — |
| Undo/redo a property edit from inspector | edit feedback/undo | `prop-edit.ts`, `live-props.svelte.ts` | partial — global undo/redo in dock and keys; no per-field feedback — `feega/src/right.blood`, `area-page.js` |
| Tap target warning card with "Grow to 44px" | element sheet warns and grows | `ElementIssues.svelte`, `site-issues.ts` | partial — tap-small issue card with Ask/Ignore; Grow only in dead code — `feega/src/sheet.blood`, `area-sheet.js` |
| Inspector sheet header: duplicate, delete, close | sheet title actions | `Properties.svelte`, `ElementTabs.svelte` | done — `feega/src/sheet.blood` |
| Inspector issue cards with Ask agent to fix / Ignore | ElementIssues cards | `ElementIssues.svelte`, `site-issues.ts` | done — `feega/src/sheet.blood`, `feega/web/area-sheet.js` |
| Element scope / breakpoint scope bar | scope bar above properties | `Properties.svelte`, `ElementIssues.svelte` | partial — element/class toggle works; breakpoint pill inert — `feega/src/sheet.blood` |
| Inspector source, copy, CMS and comment icons | element meta actions | `Properties.svelte`, `CopyButton.svelte` | partial — Ask agent and source open work; copy/CMS/comment inert — `feega/src/sheet.blood` |
| Collapsible property sections and min/max toggle | section heads, size limits | `Properties.svelte`, `PropRow.svelte` | done — `feega/src/inspector.blood` |

## Chat

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See chat column with Feego face and composer | left chat panel; face opens menu | `ChatColumn.svelte`, `AiPanel.svelte`, `ChatFooter.svelte` | done — `feega/src/talk.blood` |
| Send a message to the selected agent | type + Enter / send | `AiPanel.svelte`, `ai-state.svelte.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Pick an installed agent/provider | face menu provider list | `AgentMenu.svelte`, `ProviderChoice.svelte` | done — `feega/src/talk.blood`, `area-talk.js` |
| See missing agents / install or connect / copy install command | provider menu shows not-installed agents | `AgentMenu.svelte`, `ProviderChoice.svelte`, `AgentMenuRow.svelte` | missing — — |
| Send blocked with clear reason when no agent, engine or credits | composer blocked state | `ChatFooter.svelte`, `ai-state.svelte.ts` | done — `feega/src/talk.blood` |
| Pick model (with search) | face menu model | `AiPanel.svelte`, `AgentMenu.svelte` | done — `feega/src/talk.blood`, `area-talk.js` |
| Pick reasoning/effort | face menu reasoning | `AgentMenu.svelte`, `AgentMenuRow.svelte` | done — `feega/src/talk.blood` |
| Pick "asks me" policy | every time, big things, never, plan | `AgentMenu.svelte`, `FeegoAsks.svelte` | done — `feega/src/talk.blood`, `area-talk.js` |
| Switch chats / start new chat | face menu chats | `AiPanel.svelte`, `AgentMenu.svelte` | done — `feega/src/talk.blood`, `area-talk.js` |
| Rename / delete / search chats | chat list actions and search | `AiPanel.svelte`, `chat-list.ts` | missing — — |
| Queue: see next messages and remove/edit | queue rows above composer | `AiPanel.svelte`, `host/ai/message-queue.ts` | partial — see/remove; no edit — `feega/src/talk.blood` |
| Stop a busy reply | stop button | `ChatFooter.svelte`, `ai-state.svelte.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Retry after error / interruption | Retry chip | `AiPanel.svelte`, `ai-state.svelte.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Live activity line ("Editing x…", "Running a command…", "Thinking…") | activity line under turn | `AiPanel.svelte`, `chat-activity.ts`, `WorkingDot.svelte` | done — `feega/src/talk.blood` |
| Expand turn steps ("looked at N files", changed files) | steps and changes disclosures | `AiPanel.svelte`, `ai-view.ts` | done — `feega/src/talk.blood` |
| Per-tool rows, commands, diffs, thoughts and plan checklist | tool cards, DiffView, plan rows | `AiPanel.svelte`, `DiffView.svelte`, `ai-diff.ts`, `ai-view.ts` | missing — — |
| Answer permission card (allow, not now, always) | inline permission card | `FeegoAsks.svelte`, `ai-state.svelte.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Feego asks / quick ask (⌘K) and proactive prompts | FeegoAsks, QuickAsk | `FeegoAsks.svelte`, `QuickAsk.svelte`, `quick-ask-state.svelte.ts` | missing — — |
| Credits balance / usage and top up when out | credits line, buy link, usage line | `ChatFooter.svelte`, `AgentSummary.svelte`, `ai-state.svelte.ts` | partial — fields parsed, used in block text; no balance/buy UI — `feega/src/talk.blood` |
| Context usage meter | context usage popover in footer | `ChatFooter.svelte`, `context-usage.ts` | missing — — |
| Upgrade notice and switch agent | upgrade line with Switch/Retry | `ai-state.svelte.ts`, `AgentMenu.svelte`, `upgrade-line.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Add attachments: picture, file, screenshot, selected element | add menu, image picker | `AiPanel.svelte`, `ai-images.ts`, `file-pick.ts` | missing — menu rows disabled placeholders — `feega/src/talk.blood` |
| Paste images / files; pasted text as chip | PastedDialog and paste handling | `PastedDialog.svelte`, `pasted-composer.svelte.ts`, `ai-pasted.dom.test.ts` | partial — pasted text chips render; no paste ingest/images — `feega/src/talk.blood`, `area-talk.js` |
| Voice: talk, dictation, mic, consent/download | TalkButton, MicButton, VoiceRing, VoiceConsent | `TalkButton.svelte`, `MicButton.svelte`, `VoiceRing.svelte`, `VoiceConsent.svelte`, `voice-talk.svelte.ts` | missing — — |
| Connect apps / connectors | ConnectorsDialog | `ConnectorsDialog.svelte`, `ConnectorsButton.svelte`, `connectors.svelte.ts` | missing — row says not connected — `feega/src/talk.blood` |
| Agent settings: name, role, provider, instructions, chat detail, delete | AgentSettings panel | `AgentSettings.svelte`, `agent-configs.ts` | missing — — |
| Agent memory: notes, allow/deny items, recent changes | AgentMemory panel | `AgentMemory.svelte`, `inspect/src/memory/memory-ops.ts` | missing — — |
| Agent tools list and search | AgentTools | `AgentTools.svelte`, `agent-tools-view.ts` | missing — — |
| Agent roster / what agents did / agent rail | AgentRail, AgentSummary, AgentAvatar | `AgentRail.svelte`, `AgentSummary.svelte`, `AgentAvatar.svelte`, `roster.svelte.ts` | missing — — |
| Branch chip in chat and switch branch from chat | FeegoBranches, BranchMenu | `FeegoBranches.svelte`, `BranchMenu.svelte` | partial — header chip; chat branch page says not connected; git branch menu works — `feega/src/talk.blood`, `git.blood` |
| Background agents indicator and run banner | BackgroundIndicator, RunBanner, agent runs | `BackgroundIndicator.svelte`, `RunBanner.svelte`, `agent-status.ts` | missing — — |
| Skill proposals, agent/transcript import review | SkillProposals, ImportedTranscript, AgentImport* | `SkillProposals.svelte`, `ImportedTranscript.svelte`, `AgentImportAsk.svelte`, `AgentImportList.svelte`, `AgentImportReview.svelte` | missing — — |
| Chat markdown, code blocks, links in replies | rendered markdown and code blocks | `ai-markdown.ts`, `code-blocks.ts` | missing — — |
| Peer messages and message refused reason | peer rows and error reason | `ChatColumn.svelte`, `ai-view.ts` | done — `feega/src/talk.blood`, `area-talk.js` |
| Feego branch / worktree switching from chat footer | FeegoBranches, chat worktree selector | `FeegoBranches.svelte`, `chat-worktree.ts` | missing — — |
| Chat detail modes (conversation / steps / full) | setting changes what thread shows | `chat-detail.svelte.ts`, `inspect/src/chat-detail.ts` | partial — setting row exists; rendering does not change — `feega/src/rail.blood`, `talk.blood` |
| Composer menu root: add, connect apps, speak, provider, model, reasoning, asks, chats, branch | face menu pages and back | `AgentMenu.svelte`, `AgentMenuSearch.svelte`, `AgentMenuHead.svelte` | partial — provider/model/reasoning/asks/chats/branch; add disabled, branch inert — `feega/src/talk.blood` |
| Chat states: empty hello + Figma/Penpot, offline, busy, queue, stopped, error/retry, permission | thread and composer states | `AiPanel.svelte`, `ChatFooter.svelte`, `FeegoAsks.svelte` | partial — all drawn; tool/thought/plan rows absent — `feega/src/talk.blood` |
| Composer: Enter sends, stop while busy, orange send, context chip on selection | composer widget | `ChatFooter.svelte`, `AiPanel.svelte` | partial — send/stop/orange/selection pill; selection pill not sent in ai-send context — `feega/src/talk.blood`, `area-talk.js` |

## Layers

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open Layers panel over the stage | Layers tool / panel in edit mode | `LayersTree.svelte`, `PagesAndLayers.svelte`, `LayersHead.svelte` | done — list tree tool opens strip/panel — `feega/src/tree.blood`, `right.blood`, `panels.blood` |
| See page DOM tree with depth and names | LayersTree fed by page bridge | `LayersTree.svelte`, `layer-state.ts`, `page-bridge.ts` | done — `feega/src/tree.blood`, `feega/web/embeds.js` |
| Fold / unfold layer branches | chevrons on layer rows | `layers-strip.svelte.ts`, `layer-state.ts` | done — `feega/src/tree.blood` |
| Select layer and select element on page | click layer row | `LayersTree.svelte`, `layer-state.ts` | done — `feega/src/tree.blood`, `feega/web/embeds.js` |
| Hover layer highlights element on page | layer hover preview | `LayersTree.svelte`, `layer-state.ts` | missing — — |
| Hide / show and lock / unlock layers | layer row actions | `LayersTree.svelte`, `layer-icons.ts` | missing — — |
| Rename layer / class | layer row edit | `LayersTree.svelte`, `layer-state.ts` | missing — — |
| Reorder layers, delete, wrap | drag layers / layer menu | `LayersTree.svelte`, `layer-state.ts` | missing — — |
| Component instances, main components and detach in layers | component rows and actions | `LayersTree.svelte`, `layer-state.ts` | missing — — |
| Search layers | search field | `SearchField.svelte`, `layer-state.ts` | missing — — |
| Layers strip in classic column layout | LayersStrip and resize | `LayersStrip.svelte`, `layers-strip.svelte.ts`, `layers-width.ts` | missing — — |
| Layers strip handle, open/closed, empty/offline states | floating handle expands layer list | `LayersStrip.svelte`, `LayersTree.svelte` | done — `feega/src/tree.blood` |
| Pages list/tree inside tree pane | Pages tab and tree rows | `PagesList.svelte`, `PagesAndLayers.svelte` | partial — UI exists, unreachable — `feega/src/tree.blood`, `area-tree.js` |
| Components list inside tree pane | Components tab, folders, uses | `ComponentsList.svelte` | partial — UI exists, unreachable — `feega/src/tree.blood`, `area-tree.js` |
| Full Library panel inside tree pane | Library dialog, kind/tier/search/full screen | `LibraryDialog.svelte` | partial — exists, unreachable; add overlay has smaller library tab — `feega/src/tree.blood`, `add.blood` |
| Layer section add menu (text/heading/button/link/image/container/library) | plus button menu | `StructureMenu.svelte`, `add-menu.ts` | partial — menu in tree, unreachable, rows disabled — `feega/src/tree.blood` |

## Pages

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See Pages list/tree (routes grouped, dynamic flags) | PagesList / PagesAndLayers | `PagesList.svelte`, `PagesAndLayers.svelte`, `pages.ts`, `pages-tree.ts` | partial — tree UI exists, unreachable; top-bar route menu lists routes — `feega/src/tree.blood`, `area-tree.js`, `right.blood` |
| Switch page from Pages list | click a page row | `PagesList.svelte`, `pages.ts` | partial — unreachable in tree; route menu switches — `feega/src/tree.blood`, `right.blood` |
| Open dynamic/parameterized page and choose example values | parameter chips and sample values | `PageAddress.svelte`, `params-bar.ts`, `sample-values.ts` | missing — — |
| Create new page (route, blank / library) | New page form | `NewPage.svelte`, `NewPageCta.svelte`, `page-form.ts` | partial — form exists in tree, unreachable — `feega/src/tree.blood`, `area-tree.js` |
| Add web page from external URL | AddWebPage dialog | `AddWebPage.svelte`, `external-pages.ts` | missing — tree menu row disabled — `feega/src/tree.blood` |
| Edit page form: title, description, social image, alt, video, lock/unlock | PageForm | `PageForm.svelte`, `page-form.ts` | missing — — |
| Page hub: details, where it sits, variants | PageHub, WhereItSits | `PageHub.svelte`, `WhereItSits.svelte`, `page-hub.ts` | missing — — |
| Delete / rename page | page row menu | `PagesList.svelte`, `page-menu.ts` | missing — — |
| Manage external pages / offers | external pages and offers | `external-pages.ts`, `AddWebPage.svelte` | missing — — |
| Page variants: save, switch, apply, share, discard | PageVariant* | `PageVariantSave.svelte`, `PageVariantDialogs.svelte`, `PageVariantSwitch.svelte` | missing — — |
| Markdown / document pages: view and edit | document tab | `DocumentTab.svelte` | partial — CMS markdown entry editor exists, unreachable — `feega/src/doc.blood` |
| Page form states (route input, error, cancel) | new page form | `NewPage.svelte`, `page-form.ts` | partial — form exists with error field, unreachable — `feega/src/tree.blood` |
| Page title/route bar for dynamic routes | editable address bar and title | `PageAddress.svelte`, `page-title.ts` | partial — title from static route only — `feega/src/right.blood` |

## Components

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See Components list tree (folders, uses count) | ComponentsList tab | `ComponentsList.svelte`, `components.ts`, `components-tree.ts` | partial — tree view unreachable; add overlay lists flat components — `feega/src/tree.blood`, `add.blood`, `area-add.js` |
| Select component to preview/inspect | click component row | `ComponentsList.svelte`, `ComponentArea.svelte` | missing — — |
| Edit component props/params and apply to page | ComponentProps, ComponentParams | `ComponentProps.svelte`, `ComponentParams.svelte`, `component-props.ts` | missing — — |
| Browse components gallery/variant carousel | ComponentsGallery | `ComponentsGallery.svelte` | missing — — |
| Edit component on components canvas | ComponentsCanvas | `ComponentsCanvas.svelte` | missing — — |
| Pick component (search) to insert | ComponentPicker | `ComponentPicker.svelte`, `component-picker.ts` | partial — add overlay searches; Pick only shows waiting banner — `feega/src/add.blood`, `area-add.js` |
| Insert component instance into selection or board | ComponentItemBar, component insert | `ComponentItemBar.svelte`, `ComponentPicker.svelte` | missing — — |
| Detach component / compare with another version | ComponentArea, compare component | `ComponentArea.svelte`, `compare-component.ts` | missing — — |
| Browse library: search, kind/collection/plan filters, preview, viewport, full screen | LibraryDialog | `LibraryDialog.svelte`, `library.ts`, `LibraryThumb.svelte` | partial — add overlay library tab, search, cards; tree filters unreachable; no preview/full screen — `feega/src/add.blood`, `tree.blood`, `area-add.js` |
| Insert a library item | LibraryDialog Insert | `LibraryDialog.svelte`, `library-target.ts` | missing — — |
| Components add pane states: yours/library tabs, empty/loading/offline, waiting banner/cancel | add overlay states | `AddToBoard.svelte`, `ComponentPicker.svelte` | partial — tabs, search, states, banner; no placement — `feega/src/add.blood`, `area-add.js` |
| Library filter states (kind, tier, count) | library filters | `LibraryDialog.svelte`, `library.ts` | partial — code exists in unreachable tree pane — `feega/src/tree.blood` |

## Add

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open insert/add menu from dock plus | dock + opens insert menu | `structure-menu.ts`, `add-menu.ts`, `App.svelte` | partial — opens components/library overlay, not element insert menu — `feega/src/right.blood`, `add.blood` |
| Insert text, heading, button, link, image, container | insert menu items | `add-menu.ts`, `structure-menu.ts` | missing — — |
| Add plugin items (graphics, icons & logos, gradient presets) | more menu contributed sections | `add-menu.ts`, `plugin-menus.ts` | missing — — |
| Add web page from URL | AddWebPage | `AddWebPage.svelte` | missing — — |
| Add image (upload or URL), choose alt text | FillList, MediaPopover | `FillList.svelte`, `MediaPopover.svelte` | missing — — |
| Drop files / paste images / insert at drop target | file pick, insert-drop, image file | `insert-drop.ts`, `file-pick.ts`, `image-file.svelte.ts` | missing — — |
| Add element/component directly to a board | AddToBoard | `AddToBoard.svelte`, `BoardComponent.svelte` | missing — — |
| Tree insert menu states (text/heading/button/link/image/container/library) | add menu on layers/pages | `StructureMenu.svelte`, `add-menu.ts` | partial — menu exists in tree, unreachable, rows disabled — `feega/src/tree.blood` |

## Views

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See live device frames side by side on stage | one frame per device with labels | `DeviceBar.svelte`, `CanvasShell.svelte`, `device-stage.ts` | done — `feega/src/right.blood`, `views.blood`, `feega/web/embeds.js` |
| Choose device preset (Full, Desktop, XL, Laptop, Tablet, Phone, iPhone, Pixel, iPad) and custom width | Device menu | `DeviceBar.svelte`, `sizes.ts` | missing — — |
| Rotate device / phone frame with bezel and notch | rotate button and device frames | `DeviceBar.svelte`, `DeviceChrome.svelte`, `sizes.ts` | missing — — |
| Add / remove / arrange device frames | stage frame controls | `PagesCanvas.svelte`, `canvas-live.ts` | partial — Tablet/XL add/remove only — `feega/src/views.blood`, `right.blood` |
| Open views/places as tabs (page, Flows, Components, Focus) | View tabs and shell tabs | `views.ts`, `App.svelte`, `WorkTabs.svelte` | partial — page, app flows, changes tabs; no components/focus or plus menu — `feega/src/flows_ui.blood`, `changes.blood` |
| Split views side by side / stacked; drag zones; resize; close/focus | ViewArea | `ViewArea.svelte`, `view-actions.svelte.ts`, `view-places.ts` | missing — — |
| View settings, view lines, view menus | ViewSetting / ViewLine / view menu | `ViewSetting.svelte`, `ViewLine.svelte`, `view-menu.ts`, `view-context.ts` | missing — — |
| View tab host for data/dashboard views | ViewTabHost | `ViewTabHost.svelte` | missing — — |
| Flow places and camera per place | place cameras | `place-cameras.ts`, `camera-policy.svelte.ts` | missing — — |
| Device labels, sizes and add placeholders (+ Tablet, + Desktop XL, close) | stage placeholders and labels | `DeviceBar.svelte`, `PagesCanvas.svelte` | done — `feega/src/views.blood`, `right.blood` |
| Frame height modes (full, viewport, device) | frame height menu | `PageMenu.svelte`, `page-height.ts` | partial — height mode in checks frame menu only — `feega/src/checks.blood`, `area-checks.js` |
| Classic column layout, side panels, drag widths | classic layout toggle and panels | `App.svelte`, `ViewArea.svelte`, `layers-strip.svelte.ts` | missing — — |

## Flows

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open Flows place and see recorded flows / empty state | Flows tab and bar | `FlowsTab.svelte`, `FlowsBar.svelte`, `FlowsEmpty.svelte` | done — app flows tab, list, empty state — `feega/src/flows_ui.blood`, `area-flows.js` |
| Record a flow: name, save, discard, device switch | RecordingBar, FlowsBar, FlowsDeviceSwitch | `RecordingBar.svelte`, `FlowsBar.svelte`, `FlowsDeviceSwitch.svelte`, `host/flow-record.ts` | missing — recording buttons say not wired — `feega/src/flows_ui.blood`, `flows_map.blood` |
| Replay/play a flow, auto-replay after edits, retake step picture | RecordedFlows, PlayView | `RecordedFlows.svelte`, `PlayView.svelte`, `flow-replay.ts`, `flow-auto-replay.ts` | partial — replay wired; retake/auto-replay absent — `feega/src/flows_map.blood`, `area-flows.js` |
| See flow map: states, pages, arrows, journeys, zoom and fit | FlowMap, FlowMapTab, Journeys/States/Arrows | `FlowMap.svelte`, `FlowMapTab.svelte`, `FlowJourneys.svelte`, `FlowStates.svelte`, `JourneysBar.svelte`, `FlowArrows.svelte` | partial — journeys/states/map, pan/zoom/fit, detail; pictures/arrows placeholders — `feega/src/flows_map.blood`, `flows_ui.blood`, `area-flows.js` |
| Flow branches, gates, examples and status | flow branch/gates/examples | `flow-branch.ts`, `flow-gates.ts`, `ExamplePicker.svelte`, `ExampleField.svelte`, `flow-status.ts` | partial — status/filters/detail; branch/retake not wired; no example picker — `feega/src/flows*.blood` |
| Find my flows / flows for AI agents | FlowsBar actions | `FlowsBar.svelte`, `host/flows-host.ts` | partial — rows exist, say no agent connected — `feega/src/flows_ui.blood`, `flows_map.blood` |
| Flows tabs, audience/device pills, more menu, searchable journeys | flows header controls | `FlowsBar.svelte`, `FlowsTab.svelte`, `JourneysBar.svelte` | done — `feega/src/flows_ui.blood`, `flows_map.blood` |
| Flow map states: loading, not found, missing picture, cannot draw, needs attention | map loading/error states | `FlowMap.svelte`, `FlowStates.svelte` | done — `feega/src/flows_map.blood` |

## Boards

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open Boards place: grid, new board, empty state | Boards tab/bar/grid | `BoardsGrid.svelte`, `BoardsBar.svelte`, `BoardsEmpty.svelte`, `BoardsBeta.svelte` | missing — `feega/src/boards.blood` (stub) |
| Create, name, duplicate, delete board | BoardsBar and board tools | `BoardsBar.svelte`, `boards-state.svelte.ts` | missing — `feega/src/boards.blood` (stub) |
| Pan/zoom/fit board canvas and add frames | BoardCanvas, BoardTools | `BoardCanvas.svelte`, `BoardTools.svelte`, `board-view.svelte.ts` | missing — — |
| Add docs, text, images, links, components and frames | board item types | `BoardDoc.svelte`, `BoardText.svelte`, `BoardImage.svelte`, `BoardLink.svelte`, `BoardComponent.svelte`, `BoardFrame.svelte`, `board-kinds.ts` | missing — — |
| Edit board text/markdown | text edit in place | `board-text-edit.ts`, `BoardDoc.svelte` | missing — — |
| Arrange items: align, distribute, send back/front, drag, grips, keys | BoardArrange and drag/grips | `BoardArrange.svelte`, `board-drag.ts`, `board-grips.ts`, `board-keys.ts` | missing — — |
| Frame width/height, page/device, capture, save state, export PNG, open in tab | BoardCanvas frame controls, board shot | `BoardFrame.svelte`, `FrameSizeBox.svelte`, `board-shot.ts`, `board-frame.ts` | missing — — |
| Add current page/component/flow to board | add-to-board flow | `AddToBoard.svelte`, `BoardComponent.svelte`, `board-component.ts` | missing — — |
| Boards beta/grid/empty dialogs and notices | board pickers, cards and dialogs | `BoardsGrid.svelte`, `BoardsBeta.svelte`, `BoardsEmpty.svelte` | missing — — |

## Comments

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open comments face/list for a page | CommentsFace, CommentsList | `CommentsFace.svelte`, `CommentsList.svelte` | done — dock message button opens panel — `feega/src/comments.blood`, `area-comments.js` |
| Add comment on page/element, reply, resolve | comment composer and thread | `CommentsList.svelte`, `comments.ts` | done — composer, reply, resolve round-trip — `feega/src/comments.blood`, `area-comments.js` |
| Write round summary and publish new review round | summary field and publish | `CommentsList.svelte`, `comments.ts` | done — `feega/src/comments.blood`, `area-comments.js` |
| Send comment to agent or copy for agent | thread actions | `CommentsList.svelte` | done — `feega/src/comments.blood`, `area-comments.js` |
| Save comment as design rule | thread action | `CommentsList.svelte`, `host/design-rule.ts` | done — resolve-with-rule option — `feega/src/comments.blood` |
| Comments on shared snapshot (targets, resolved) | snapshot comments and target resolution | `snapshot-comments.ts`, `snapshot-target.ts` | partial — snapshot target shown; no target resolution — `feega/src/comments.blood`, `area-comments.js` |
| Comments disabled/empty ask card with Share / Not now | share-to-enable prompt | `CommentsFace.svelte`, `CommentsList.svelte` | done — `feega/src/comments.blood` |
| Comments unread badge in menus | comments row with unread count | `FeegaMenu.svelte`, `CommentsFace.svelte` | missing — — |
| Comments error, note toast, show/hide resolved, access states | comments faces and states | `CommentsFace.svelte`, `CommentsList.svelte`, `visitor-account.ts` | done — `feega/src/comments.blood`, `area-comments.js` |

## Checks

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open page checks menu and panel | Checks menu / panel | `ChecksMenu.svelte`, `ChecksPanel.svelte` | done — trigger, panel, close — `feega/src/checks.blood`, `area-checks.js` |
| See site checks and issues for pages/routes | SiteChecks and site checks state | `SiteChecks.svelte`, `site-checks.svelte.ts`, `site-issues.ts` | partial — current frame reports and audit paths only — `feega/src/checks.blood`, `area-checks.js` |
| Check markers / problem badges on page; toggle badges | CheckMarkers, ProblemBadges, BadgesToggle | `CheckMarkers.svelte`, `ProblemBadges.svelte`, `BadgesToggle.svelte`, `check-markers.ts` | partial — pins/chips/popovers; source chips decorative, badge toggle absent — `feega/src/checks.blood`, `area-checks.js` |
| See element issues (source, problems) in editor | ElementIssues | `ElementIssues.svelte`, `site-probe.ts` | done — `feega/src/sheet.blood`, `area-sheet.js` |
| Fix issue with Feego/agent | Fix action / site fix | `ChecksPanel.svelte`, `site-fix.ts`, `site-driver.ts` | partial — checks Fix says no agent; sheet Ask agent pre-fills prompt — `feega/src/checks.blood`, `sheet.blood` |
| Ignore problem / button exception | problem actions and tracking | `problem-actions.ts`, `problem-tracking.svelte.ts`, `problem-pins.ts` | partial — ignore local/engine; no button exception — `feega/src/checks.blood`, `sheet.blood`, `area-checks.js` |
| Run design audit / install Impeccable / review trajectory | design audit and drift findings | `ChecksMenu.svelte`, `design-drift.ts`, `host/design-audit` | partial — local page design rules; Impeccable says not connected; no audit/drift — `feega/src/checks.blood`, `area-checks.js` |
| Persona reviews and findings list (filters, re-review, fix with agent) | FindingsList, PersonaAvatar, MoodSparks | `FindingsList.svelte`, `PersonaAvatar.svelte`, `MoodSparks.svelte`, `personas-view.svelte.ts` | missing — — |
| SEO page checks / edit page SEO | ChecksMenu SEO action, SeoPanel | `ChecksMenu.svelte`, `packages/cms-ui/src/SeoPanel.svelte` | partial — SEO findings; SEO editor placeholder — `feega/src/checks.blood`, `area-checks.js` |
| Impact label, focus usage, copy checks | impact/focus overlays | `ImpactLabel.svelte`, `impact-view.ts`, `focus-usage.ts`, `copy-checks.ts` | partial — copy-slop rule runs; impact/focus overlays absent — `feega/web/area-checks.js` |
| Switch frame height mode (full height, fixed, size) | frame height options | `PageMenu.svelte`, `page-height-icons.ts`, `page-height.ts` | partial — full/classic/device height in frame menu only — `feega/src/checks.blood`, `area-checks.js` |
| Tap-target warning and "Grow to 44px" | element sheet issue card | `ElementIssues.svelte`, `site-issues.ts` | partial — warning and Ask/Ignore; Grow absent — `feega/src/sheet.blood`, `area-sheet.js` |
| Checks panel groups (errors/warnings/suggestions), Fix buttons, source chips, badges row | checks panel body | `ChecksPanel.svelte`, `ChecksMenu.svelte` | partial — groups and counts; Fix opens SEO; source chips decorative — `feega/src/checks.blood` |
| Check marker popovers with Fix with agent / Ignore and loose-issue list | pin/loose popovers | `ChecksPanel.svelte`, `ProblemBadges.svelte` | done — `feega/src/checks.blood` |
| Checks trigger badge/counts, offline/not-checked state | checks button and empty states | `ChecksMenu.svelte`, `ChecksPanel.svelte` | done — `feega/src/checks.blood`, `area-checks.js` |

## Changes

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open changes/history list and see edits | ChangesTab, ChangesList | `ChangesTab.svelte`, `ChangesList.svelte`, `changes-log.ts` | done — `feega/src/changes.blood`, `area-changes.js` |
| Open source / diff for a change; toggle visual vs source | change actions, DiffView | `ChangesList.svelte`, `DiffView.svelte`, `change-actions.ts` | partial — diff/source text; visual cards not drawn; source open exists — `feega/src/changes.blood`, `area-changes.js` |
| Undo one edit / redo / undo all | undo/redo controls and shortcuts | `ChangesList.svelte`, `checkpoints.svelte.ts`, `host/edit-journal.ts` | partial — undo edit/revert and page undo/redo; changes panel redo absent — `feega/src/changes.blood`, `area-page.js` |
| Compare before/after with slider; compare routes/variants | ChangesStage, CompareView | `ChangesStage.svelte`, `CompareView.svelte`, `CompareButton.svelte`, `changes-compare.ts` | partial — hold/slide controls and compare lists; pictures/pixel diff not connected — `feega/src/changes.blood`, `area-changes.js` |
| Revert edit (dialog, revert through dependants) | RevertDialog and revert action | `RevertDialog.svelte`, `change-actions.ts`, `host/revert-plan.ts` | done — `feega/src/changes.blood`, `area-changes.js` |
| Save/restore checkpoints | checkpoints | `checkpoints.svelte.ts` | done — `feega/src/changes.blood`, `area-changes.js` |
| Review proposals: accept, discard, open picture | ProposalsMenu and proposals state | `ProposalsMenu.svelte`, `view-proposals.ts` | partial — list, accept, discard; pictures not drawn — `feega/src/changes.blood`, `area-changes.js` |
| Swipes: review deck, cards, feed, run/revert | Swipes screens and cards | `SwipesFeed.svelte`, `SwipesFace.svelte`, `SwipeCard.svelte`, `ReviewDeck.svelte`, `swipe-state.svelte.ts`, `swipes/swipe-deck.svelte.ts` | partial — deck, yes/no/confirm/undo/hush; change-with-agent not wired — `feega/src/changes.blood`, `area-changes.js` |
| Design swipes / design capture | DesignSwipe and design swipe state | `DesignSwipe.svelte`, `design-swipe.svelte.ts` | missing — — |
| Routines panel: list, run now, copy URL/secret/command | RoutinesPanel | `RoutinesPanel.svelte`, `routine-view.ts` | done — list, run, enable, copy, history — `feega/src/changes.blood`, `area-changes.js` |
| Review pins/tracking: re-review, fix with agent, resolve | ReviewPins, review tracking | `ReviewPins.svelte`, `review-tracking.svelte.ts` | partial — resolve works; re-review/fix say not wired — `feega/src/changes.blood`, `area-changes.js` |
| Discard all changes / copy changes for agent | ChangesList actions | `ChangesList.svelte` | done — `feega/src/changes.blood`, `area-changes.js` |
| Changes tools menu: proposals, swipes, routines, git refs, compare, review notes | plus/tools menu | `ChangesTab.svelte`, `ProposalsMenu.svelte` | partial — tools reachable; preview gaps above — `feega/src/changes.blood` |
| Changes panel open/close/back/detail/tools states | changes tab states | `ChangesTab.svelte`, `ChangesList.svelte` | done — `feega/src/changes.blood`, `area-changes.js` |
| Revert dependants dialog, revert-all confirm, discard-all confirm | confirmation dialogs | `RevertDialog.svelte`, `ChangesList.svelte` | done — `feega/src/changes.blood` |
| Cloud save bar: state, save, pull, action links | CloudSave, CloudSaveBar, CloudSteps | `CloudSave.svelte`, `CloudSaveBar.svelte`, `CloudSteps.svelte`, `cloud-save.ts` | partial — bar, Save, Pull, actions; cloud steps absent — `feega/src/changes.blood`, `area-changes.js` |

## Git

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See current branch chip | branch chip next to header | `FeegoBranches.svelte`, `branch-state.svelte.ts` | done — `feega/src/git.blood`, `area-git.js` |
| Open branch menu: search, create/name, switch, checkout commit, recent commits | BranchMenu via BranchesButton | `BranchMenu.svelte`, `BranchesButton.svelte`, `git-state.svelte.ts` | done — `feega/src/git.blood`, `area-git.js` |
| Commit: message, identity fields, commit only, open in source control | GitCommit | `GitCommit.svelte`, `git-view.ts` | done — commit form, scope, quick commit, identity fix, open SCM — `feega/src/changes.blood`, `area-changes.js` |
| Push / pull / sync / update / PR notice | git actions and notices | `SyncNotice.svelte`, `PrNotice.svelte`, `git-state.svelte.ts` | partial — push/update/PR notices; not all states — `feega/src/changes.blood`, `area-changes.js` |
| Worktrees panel: list, switch, create agent task, compare/merge/discard/peek/scope | WorktreePanel, WorktreeSwitcher | `WorktreePanel.svelte`, `WorktreeSwitcher.svelte`, `worktree-panel.svelte.ts`, `worktree-switch.ts` | partial — list/open/create task; compare/merge/discard in changes; peek/scope absent — `feega/src/git.blood`, `changes.blood`, `area-git.js` |
| Cloud save / save bar / steps for cloud work | CloudSave, CloudSaveBar, CloudSteps | `CloudSave.svelte`, `CloudSaveBar.svelte`, `CloudSteps.svelte`, `cloud-save.ts` | partial — bar/save/pull/actions; steps absent — `feega/src/changes.blood`, `area-changes.js` |
| Git refs cards: load ref, open on GitHub | RefCard and git refs | `RefCard.svelte`, `git-refs.svelte.ts`, `git-view.ts` | done — lookup, card, fork confirm, open GitHub — `feega/src/changes.blood`, `area-changes.js` |
| Connect/manage GitHub account (settings) | GitHub settings page | `github-view.ts`, `src/lib/components/settings/pages/GithubPage.svelte` | partial — hub row/action; repo access/logout missing — `feega/src/rail.blood`, `area-rail.js` |
| Choose where edits go (current branch vs worktree) | EditDestinationMenu | `EditDestinationMenu.svelte`, `git-view.ts` | partial — setting row and JS message; no menu — `feega/src/rail.blood`, `area-changes.js` |
| Worktree switcher popup: search branches, current mark, states, Manage | ⇧⌘O/⌥ switcher | `WorktreeSwitcher.svelte`, `worktree-switch.ts` | done — `feega/src/git.blood`, `area-git.js` |
| Worktree panel states: no repo, closed worktrees, not git, loading/error | worktree panel states | `WorktreePanel.svelte`, `git-state.svelte.ts` | done — `feega/src/git.blood`, `area-git.js` |

## Share

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open share menu from top bar | ShareMenu/SharePopover | `ShareMenu.svelte`, `SharePopover.svelte` | done — `feega/src/right.blood`, `share.blood`, `area-share.js` |
| Start/stop live sharing; copy/open link; who can open, expiry, who is here, remove viewer | SharePanel, SharePopover, ShareQr | `SharePanel.svelte`, `SharePopover.svelte`, `ShareQr.svelte`, `share-view.ts` | partial — create/stop/copy/open, confirm, people/role/remove; QR blank, no visibility/expiry — `feega/src/share.blood`, `area-share.js` |
| Make/revoke client preview link; invite client by email/site | InviteClient, client preview | `InviteClient.svelte`, `SharePopover.svelte`, `client-preview-view.ts` | partial — handoff and team invite; no client invite form — `feega/src/share.blood` |
| Handoff menu: set up, copy prompt, check, open Studio | HandoffMenu | `HandoffMenu.svelte`, `handoff-menu.ts`, `handoff-prompt.ts` | done — `feega/src/share.blood`, `area-share.js` |
| Visitor sign-in / account for shared pages | visitor account flow | `visitor-account.ts`, `share-view.ts` | partial — visitor state and linked pages; auth actions placeholders — `feega/src/rail.blood`, `area-rail.js` |
| Public share page (s/id): snapshot, comments, aside, verdict | shared page routes | `src/routes/s/[id]/+page.svelte`, `+page.server.ts`, `snapshot/[...path]/+server.ts`, `src/routes/v/[token]/+server.ts` | missing — — |
| Links page listing shared links | web links page and component | `src/routes/app/links/+page.svelte`, `src/lib/components/app/Links.svelte` | partial — account hub card with external link — `feega/src/rail.blood` |
| Share subpages: open on my phone, people, team, handoff | share menu navigation | `SharePopover.svelte`, `SharePanel.svelte` | done — `feega/src/share.blood`, `area-share.js` |
| Share QR code drawing | ShareQr / share QR canvas | `ShareQr.svelte`, `share-qr.ts` | missing — blank white box — `feega/src/share.blood` |
| Share states: signed out, waiting, starting, live, unavailable, confirm, error | share panel states | `SharePopover.svelte`, `share-view.ts` | done — `feega/src/share.blood`, `area-share.js` |
| Publish button/menu | PublishButton in top bar | `PublishButton.svelte`, `publish-button.ts` | done — top-bar button opens staging/production card — `feega/src/right.blood`, `share.blood` |
| Publish the site / deploy | publish action / host deploy | `PublishButton.svelte`, `host/deploy` | done — deploy, prepare prompt, copy prompt, fix with agent — `feega/src/share.blood`, `area-share.js` |
| See publish list: approve, reject, undo publish | PublishList | `PublishList.svelte` | missing — — |
| Configure publishing rules and branch | PublishSettings | `PublishSettings.svelte` | missing — — |
| Ask agent / copy for external agent on publish failure | PublishButton fallback actions | `PublishButton.svelte` | done — `feega/src/share.blood` |
| Publishing from web studio (site edit publish/schedules) | web studio publish endpoints | `src/routes/studio/[site]/+page.svelte`, `src/lib/studio/web-port.ts` | missing — — |

## Import

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Import from Figma: connect, paste link, read file/components/screens, choose/apply, pictures/tokens | FigmaImport, FigmaComponents/Screens/Made | `FigmaImport.svelte`, `FigmaComponents.svelte`, `FigmaScreens.svelte`, `FigmaMade.svelte`, `figma-import-copy.ts` | partial — full flow wired; previews not drawn — `feega/src/imports.blood`, `area-imports.js` |
| Import from Penpot: token, file link, boards, apply | PenpotImport | `PenpotImport.svelte`, `host/penpot` | partial — token/file/board/apply; previews not drawn — `feega/src/imports.blood`, `area-imports.js` |
| Import a conversation: find sessions, paste conversation, import file, continue agent | ImportDialog, ImportButton | `ImportDialog.svelte`, `ImportButton.svelte`, `import-state.svelte.ts` | missing — — |
| Review imported agent sessions: add all, ignore all, later, rescan | AgentImport screens | `AgentImportAsk.svelte`, `AgentImportList.svelte`, `AgentImportReview.svelte`, `agent-import.svelte.ts` | missing — — |
| Paste text/image into composer | PastedDialog, pasted composer | `PastedDialog.svelte`, `pasted-composer.svelte.ts` | partial — pasted text rows display; no ingest/images — `feega/src/talk.blood`, `area-talk.js` |
| Designs: files, panel/editor, samples, logos, link cards, drift list | DesignsTab and design components | `DesignsTab.svelte`, `DesignPanel.svelte`, `DesignEditor.svelte`, `DesignSample.svelte`, `DesignLogos.svelte`, `DesignLinkCard.svelte`, `DriftList.svelte` | missing — — |
| Token editor/import, roles list, typography preview | token and preview panels | `TokenEditor.svelte`, `TokenImport.svelte`, `RolesList.svelte`, `TypographyPreview.svelte` | partial — import maps tokens; no editor/roles/preview — `feega/src/imports.blood` |
| Bring in from other design sources (Figma/Penpot pills in chat) | Figma/Penpot entry pills | `FigmaImport.svelte`, `PenpotImport.svelte`, `import-sources.ts` | done — `feega/src/talk.blood`, `imports.blood`, `area-imports.js` |
| Figma states: signed out, connect team, file read, token diff same/new, components map/questions, screens route/mode, applied/made, errors | Figma wizard pages and dialogs | `FigmaImport.svelte`, `FigmaComponents.svelte`, `FigmaScreens.svelte`, `FigmaMade.svelte` | done — all steps, confirm/map panels, errors — `feega/src/imports.blood`, `area-imports.js` |
| Figma paste/drop handlers for HTML, .fig file and pictures | paste/drop import | `FigmaImport.svelte`, `figma-import-copy.ts` | done — `feega/web/area-imports.js`, `feega/src/imports.blood` |
| Penpot modal states: token input, env token confirm, file URL, board menu/apply, inserted note | PenpotImport states | `PenpotImport.svelte` | partial — steps wire engine; previews not drawn — `feega/src/imports.blood`, `area-imports.js` |
| Imports overlay close and Escape | close button and Escape | `FigmaImport.svelte`, `PenpotImport.svelte` | done — `feega/src/imports.blood` |

## Data

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open Data place/bar/panel/home | DataBar, DataPanel, DataHome | `DataBar.svelte`, `DataPanel.svelte`, `DataHome.svelte` | missing — `feega/src/data.blood` (stub) |
| Browse tables/views, search, sort, refresh, load more, read-only state | DataPanel filters/actions | `DataPanel.svelte`, `data-view.ts`, `data-views.ts` | missing — — |
| Show a data view on page; edit data mode | Show on page, data mode | `DataPanel.svelte`, `data-mode.ts`, `data-edit.ts` | missing — — |
| Write/edit a row: field edits, insert/delete, confirm, row sheet prev/next | RowSheet and row editing | `RowSheet.svelte`, `row-fields.ts`, `row-search.ts`, `display-cell.ts` | missing — — |
| Dashboards: list, view, refresh, drag width, charts, controls, date range, compare | DashboardView, DashChart, DashControls | `DashboardView.svelte`, `DashChart.svelte`, `DashControls.svelte`, `dashboard-charts.ts`, `dashboard-controls-view.ts` | missing — — |
| Dashboard actions: preview, run, approve functions, auto-update, share/stop link | ActionPill, ActionDialog, ActionBanner | `ActionPill.svelte`, `ActionDialog.svelte`, `ActionBanner.svelte`, `dashboard-actions.ts` | missing — — |
| Data collections / collections view / data cursors | CollectionsBar and collections view | `CollectionsBar.svelte`, `packages/cms-ui/src/collections/CollectionsView.svelte`, `DataCursors.svelte` | partial — studio lists collections/views only, unreachable — `feega/src/doc.blood`, `area-doc.js` |
| View versions/history: refresh, undo, revert, remove | ViewTabHost and view actions | `ViewTabHost.svelte`, `view-actions.svelte.ts` | missing — — |
| Ask agent / read docs when data is empty | DataEmpty actions | `DataEmpty.svelte`, `data-agent-prompt.ts` | partial — CMS studio empty data shows copy prompt/docs, unreachable — `feega/src/doc.blood`, `area-doc.js` |
| DataBar / DataPanel / DataHome states and header controls | data place header and empty states | `DataBar.svelte`, `DataHome.svelte` | missing — `feega/src/data.blood` (stub) |

### Seen in the running app, 28 Dec (fixture project, 1440x900, branch blood/data-cms)

| Feature | Dev | Blood | Reached from | Notes |
|---|---|---|---|---|
| Data tables/views list | tabs under + > data submenu | works, one data tab with side list | + > data | differs: dev opens each table or view as its own tab |
| Studio (CMS) | + > studio | works | + > studio | Blood shows "No pages yet" where dev lists Home; no Invite client, no Publish bar |
| Dashboard tabs ("your tabs") | listed in + | absent until Data is opened once | + after Data | Blood menu has no studio row nor dashboards at start |
| Files table view (Users) | works | works, Read only chip | data list | |
| Dashboard metric, bar chart, controls | works | works | data list > Launch | Blood: no sparkline, date labels cut ("2026-12-.."), Compare is a chip not a checkbox |
| Approve functions | works | works | banner | |
| Run an action | works | works, files written, log written | Count users button | toast covers the button |
| Edit entry title, draft | works | works, bytes match dev | posts > entry | proved on disk |
| Entry tags and body | works | tags read; body read only ("not available in this build") | | |
| Markdown table cell edit, Add row, Delete row | works | inert: no cell edit, no Add row, no Delete | Launch posts table | not done |
| Show on page, row sheet, history/revert, translations, SEO fields, schedule | present | not seen | | not tested |
| Delete row (dev code read) | asks through the action dialog (preview, confirm); markdown file moves to `.removed`, no in-app undo | not built | Launch posts table | needs `dwrite` rows from `area-data.js` (ops, columns, types) and a `table-edit` message to the engine |
| Tab per table, view, dashboard | own tab with name and icon | one data tab with side list | `+` | needs a tab record `kind:id`, title, icon in `tabs.blood`; `+` data submenu, studio row and dashboards at engine link in `plus.blood` |

## CMS

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open content editor / content app and edit site content | ContentApp, ContentEditor, ContentPanel, ContentSide | `ContentApp.svelte`, `ContentEditor.svelte`, `ContentPanel.svelte`, `ContentSide.svelte` | partial — CMS studio/collection/entry exists in doc.blood, nothing opens it — `feega/src/doc.blood`, `area-doc.js` |
| Edit content fields online (text, images, links) with saved state | ContentField, ContentOverlay | `ContentField.svelte`, `ContentOverlay.svelte`, `content-chrome.ts` | missing — — |
| Add/remove/reorder content blocks | BlockMenu and content outline | `BlockMenu.svelte`, `content-outline.ts` | partial — markdown block editor add/convert/wrap/move/remove, unreachable — `feega/src/doc.blood`, `area-doc.js` |
| Collections: switch pages/collections/data, browse entries, edit entry fields | CollectionsBar, collections view | `CollectionsBar.svelte`, `packages/cms-ui/src/collections/CollectionsView.svelte`, `entries-port.ts` | partial — studio/collections/entries/fields/CRUD, unreachable — `feega/src/doc.blood`, `area-doc.js` |
| Changes/history; undo staged changes; "Written" view | ChangedList, HistoryPanel, content changes | `ChangedList.svelte`, `HistoryPanel.svelte`, `content-changes.ts`, `content-pages.ts` | missing — — |
| Draft/submit/approve/reject content; schedule publish | content workflow, ScheduleBox | `ContentPanel.svelte`, `ScheduleBox.svelte`, `host/content` | partial — draft toggle only; no workflow/schedule — `feega/src/doc.blood` |
| SEO panel: title/description, preview, social image upload | SeoPanel | `packages/cms-ui/src/SeoPanel.svelte`, `content-view.ts` | partial — checks SEO placeholder, no fields — `feega/src/checks.blood` |
| Translations panel: languages, search, write, missing badges, locale switch | TranslationsPanel, LocaleSwitch | `TranslationsPanel.svelte`, `packages/cms-ui/src/LocaleSwitch.svelte`, `translations-view.ts` | missing — — |
| Media popover: web address, upload, alt text | MediaPopover | `MediaPopover.svelte` | missing — — |
| Page trail / byline / page hub inside CMS | page hub and trail | `PageHub.svelte`, `Byline.svelte`, `page-trail.ts` | missing — — |
| Studio site editor (web studio picker and per-site screen) | web studio screens | `src/routes/studio/+page.svelte`, `src/routes/studio/[site]/+page.svelte`, `packages/cms-ui/src/Studio.svelte`, `StudioBar.svelte` | partial — local studio/collection/entry editor exists, unreachable; no web picker — `feega/src/doc.blood`, `area-doc.js` |
| Template input and page form in CMS | TemplateInput, PageForm | `packages/cms-ui/src/TemplateInput.svelte`, `PageForm.svelte` | missing — — |
| Entry editor states: loading, failed read, retry, saved/saving, delete confirm, create, preview, search/sort | markdown/YAML entry editor and collection states | `ContentEditor.svelte`, `CollectionView.svelte` | partial — all present, unreachable — `feega/src/doc.blood`, `area-doc.js` |
| Studio empty/offline states, data views list, copy data prompt | CMS studio home states | `ContentPanel.svelte`, `DataEmpty.svelte` | partial — present, unreachable — `feega/src/doc.blood`, `area-doc.js` |

## Settings

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Open settings from logo menu or ⌘, | LogoMenu settings; desktop menu | `LogoMenu.svelte`, `FeegaSettings.svelte`, `desktop/src/main/menu.ts` | partial — logo opens settings; ⌘, unwired; no desktop menu — `feega/src/rail.blood`, `area-rail.js` |
| Toggle boolean setting | settings groups hold switch rows | `FeegaSettings.svelte`, `settings-state.svelte.ts`, `inspect/src/settings.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Pick a choice setting from submenu | choice row opens options | `FeegaSettings.svelte`, `settings-state.svelte.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Edit text setting (dev command, relay URL) and submit | text row opens field | `FeegaSettings.svelte`, `inspect/src/settings.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Read version / framework / styling facts | settings header facts | `FeegaSettings.svelte`, `inspect/src/settings.ts` | partial — version shown; framework/styling only in start mirror — `feega/src/rail.blood`, `start.blood`, `area-start.js` |
| Dev server popover: framework, command, port, copy URL, open browser | ServerPopover | `ServerPopover.svelte`, `host/server-info.ts` | missing — `feega/src/server.blood` (stub) |
| Agent settings: edit/add/remove agent definitions, tools, memory, chat detail | AgentSettings + agent defs/tools | `AgentSettings.svelte`, `AgentTools.svelte`, `AgentMemory.svelte`, `agent-configs.ts` | missing — — |
| Settings backups: list and restore | FeegaSettings backup list | `FeegaSettings.svelte`, `host/settings-safe/settings-backup.ts` | missing — — |
| Notifications settings (toggles, notify phone, daily report) | settings groups / notification rows | `FeegaSettings.svelte`, `inspect/src/settings.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| View and window settings (layout, edit destination, chat detail, motion, flags) | ViewSetting and view actions | `ViewSetting.svelte`, `view-actions.svelte.ts`, `ViewLine.svelte` | partial — rows persist; UI does not react to layout/chat detail/edit destination — `feega/src/rail.blood` |
| Agent memory & tools settings reachable from settings/menu | Agent settings subpanels | `FeegaMenu.svelte`, `AgentMemory.svelte`, `AgentTools.svelte` | missing — — |
| Start-screen settings mirror: version, groups, switch/choice/text rows | menu shown on home/start | `LogoMenu.svelte`, `FeegaSettings.svelte` | partial — duplicate older settings list, wired to host setting — `feega/src/start.blood`, `area-start.js` |
| Settings groups: general, dev server, ai agents, notifications; choice pages with check | grouped settings navigation | `LogoMenu.svelte`, `FeegaSettings.svelte`, `inspect/src/settings.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Settings updates / backups / sign in to project rows | FeegaMenu settings extras | `FeegaMenu.svelte` | missing — — |
| Settings loading/offline and pending switch state | settings loading and pending write | `FeegaSettings.svelte`, `settings-state.svelte.ts` | partial — offline message; no pending state — `feega/src/rail.blood` |

## Account

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Sign in through system browser (providers, loopback/custom scheme, safeStorage) | sign-in dialog/menu opens browser, waits for callback | `SignInDialog.svelte`, `SignInMenu.svelte`, `host/chrome-session/sign-in.ts`, `desktop/src/main/account.ts` | partial — browser-session sync dialog and sign-in request; hub providers/email/OAuth placeholders — `feega/src/rail.blood`, `area-rail.js` |
| See signed-in email/role and account menu page | account menu shows email, role, sign in/out | `FeegaMenu.svelte`, `LogoMenu.svelte` | done — `feega/src/rail.blood`, `area-rail.js` |
| Sign out | account menu Sign out | `FeegaMenu.svelte`, `desktop/src/main/account.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Team: switch team, manage team, members, invites, roles, plan banner | team screens and API | `FeegaMenu.svelte`, `desktop/src/main/team-api.ts`, `TeamPage.svelte`, `src/routes/app/team/+page.svelte` | partial — switch, invite, role pick, manage link; members list/plan banner/rename not connected — `feega/src/rail.blood`, `area-rail.js` |
| Billing: plan, checkout, portal, invoices; credits top-up | web billing and credits pages plus desktop links | `BillingPage.svelte`, `CreditsPage.svelte`, `desktop/src/main/links.ts` | partial — credits/plan and external links; no checkout/portal/invoices — `feega/src/rail.blood`, `area-rail.js` |
| Profile settings: names, organization, avatar, delete account | web profile settings page | `ProfilePage.svelte`, `src/routes/app/settings/profile/+page.svelte` | partial — fields; save/photo/delete not connected — `feega/src/rail.blood`, `area-rail.js` |
| GitHub account connect/logout | GitHub settings page and desktop view | `GithubPage.svelte`, `github-view.ts` | partial — connect/manage action; repo access/logout missing — `feega/src/rail.blood`, `area-rail.js` |
| Notification channels (push, Telegram) | notification and Telegram panels | `NotificationsPanel.svelte`, `TelegramPanel.svelte` | partial — panels say not connected — `feega/src/rail.blood` |
| Settings overview page | web settings shell and tabs | `src/routes/app/settings/+layout.svelte`, `SettingsTabs.svelte`, `src/routes/app/settings/+page.svelte` | partial — hub overview; no tabs — `feega/src/rail.blood` |
| Hosts/machines, paired devices, phone pairing/QR/remove, browser pairing | machines page, PhoneDialog, PhoneDevices | `src/routes/app/hosts/+page.svelte`, `Machines.svelte`, `PhoneDialog.svelte`, `PhoneDevices.svelte` | partial — pair show/remove/browsers off and QR; machines/add computer not connected — `feega/src/rail.blood`, `area-rail.js` |
| Studios, links pages and cloud env/sandbox controls | web studios/links/env/sandbox screens | `src/routes/app/studios/+page.svelte`, `links/+page.svelte`, `env/[project]/+page.svelte`, `sandbox/[project]/+page.svelte` | partial — placeholder pages with external links — `feega/src/rail.blood` |
| Support / star prompt actions (star, follow, Discord, coffee, share) | SupportList, StarPrompt, menu support rows | `SupportList.svelte`, `StarPrompt.svelte` | done — `feega/src/rail.blood`, `area-rail.js` |
| Carry work to Cloud / other computers (consent, answer, bring, keep, dismiss) | CarryNotice and home carry flow | `CarryNotice.svelte`, `host/carry-session.ts`, `cloud-work.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Web auth pages: login, reset, OAuth callback, onboarding, CLI device/callback, OAuth consent, export | web auth routes | `src/routes/login/+page.svelte`, `auth/reset-password/+page.svelte`, `auth/callback/+server.ts`, `cli/device/+page.svelte`, `cli/callback/+page.svelte`, `oauth/authorize/+page.svelte`, `account/export/+server.ts` | partial — hub auth pages drawn; actions say account server not connected; export link works — `feega/src/rail.blood` |
| Account hub side navigation (overview, projects, profile, billing, team, github, notifications, hosts, studios, links, env, sandbox, support) | account hub side bar | `FeegaMenu.svelte`, `src/routes/app/+layout.svelte` | done — `feega/src/rail.blood` |
| Account sign-in dialog states (browser list, reading, default, synced, problem, retry, full disk, not now) | SignInDialog and status variants | `SignInDialog.svelte`, `SignInMenu.svelte` | done — `feega/src/rail.blood`, `area-rail.js` |
| Phone install menu (iOS QR/link/copy, Android coming soon) | rail phone button | `PhoneDialog.svelte`, `ShareQr.svelte` | done — `feega/src/rail.blood`, `area-rail.js` |
| Account menu states: signed in, waiting, cancelled, signed out, guest/visitor | account menu faces | `FeegaMenu.svelte`, `LogoMenu.svelte`, `visitor-account.ts` | done — `feega/src/rail.blood`, `area-rail.js` |
| Cookie settings placeholders | cookie settings panel | `src/lib/components/settings/CookiePanel.svelte` | partial — placeholder notice only — `feega/src/rail.blood` |
| Account profile delete confirmation | delete account dialog | `ProfilePage.svelte` | partial — type DELETE validation; server not connected — `feega/src/rail.blood` |

## Home

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| See home screen (stage, Feego, open/new buttons) | HomeStart when no project open | `home/HomeStart.svelte`, `home/home.svelte.ts` | done — shown when engine disconnected / no project — `feega/src/start.blood`, `area-start.js` |
| See project list (open, recent, status, search, switch) | HomeList and project dropdown | `home/HomeList.svelte`, `home/home-bridge.ts`, `home/home.svelte.ts` | partial — recents with age, search above 6, switch; no cloud rows or live status — `feega/src/start.blood`, `feega/src/welcome.blood`, `pages_mac.m` |
| Your projects dropdown: current project, open folder, cloud, new, clone | home project dropdown actions | `home/HomeList.svelte`, `home/home-bridge.ts`, `desktop/src/main/desk.ts` | partial — recents, open a folder and project switch work on the Mac app; cloud and clone say not connected — `feega/src/start.blood`, `pages_mac.m` |
| New project: describe, choose stack/template/agent, scaffold, install, open | NewProject, product stage | `home/NewProject.svelte`, `home/new-project.svelte.ts`, `home/product/ProductStage.svelte`, `desktop/src/main/project-creator.ts` | partial — text form; create says needs desktop host and agent — `feega/src/start.blood`, `area-start.js` |
| Open a folder / pick folder | host folder picker | `home/HomeStart.svelte`, `desktop/src/main/main.ts`, `desktop/src/main/open-plan.ts` | partial — Mac app: system picker from the start screen; picker click itself untested — `feega/src/start.blood`, `pages_mac.m` |
| Clone a repository / bring in a folder | clone/plan and bring dialog | `desktop/src/main/clone.ts`, `home/BringDialog.svelte`, `desktop/src/main/deep-link.ts` | missing — — |
| Onboarding / welcome: goals, wish, "Shall I set it up?", origins | Onboarding, WelcomeCard/Choices/Origins | `Onboarding.svelte`, `WelcomeCard.svelte`, `WelcomeChoices.svelte`, `WelcomeOrigins.svelte` | partial — phases/goals/wish/origin drawn; setup needs agent — `feega/src/start.blood`, `area-start.js` |
| First run: new app vs project, describe app, choose how to decide, findings | FirstRunFace and first-run state | `FirstRunFace.svelte`, `first-run.svelte.ts` | partial — steps drawn; findings empty, decides send first-run-done — `feega/src/start.blood`, `area-start.js` |
| Profile questions: role, work setting, team size, how found | ProfileAsk, ProfileQuestions | `ProfileAsk.svelte`, `ProfileQuestions.svelte` | done — send profile-answer/skip — `feega/src/start.blood`, `area-start.js` |
| Support list on first run (star, share, coffee, etc.) | SupportList | `SupportList.svelte`, `onboarding-slides.ts` | done — `feega/src/start.blood`, `area-start.js` |
| Notices: update available, what's new, email signup | Notices stack | `Notices.svelte`, `NoticeLine.svelte` | partial — cards and email send; update action missing — `feega/src/start.blood`, `area-start.js` |
| Project menu on home (open, recent, new, close, show folder) | project menu dropdown | `ProjectMenu.svelte`, `project-menu.ts`, `ProjectDropdown.svelte` | partial — open, recent, search, new rows; no close/show folder — `feega/src/start.blood` |
| Home asks / agent logos / stage wait | HomeAsks, AgentLogo, StageWait | `home/HomeAsks.svelte`, `home/AgentLogo.svelte`, `home/StageWait.svelte` | missing — — |
| Workspace notices: still there, session ended, cut off, lost edits, switch veil | remaining home face components | `StillThere.svelte`, `SessionEnded.svelte`, `CutOff.svelte`, `LostEdits.svelte`, `SwitchVeil.svelte` | missing — — |
| Web home/projects/new routes adapted to desktop home | web dashboard home | `src/routes/app/+page.svelte`, `src/routes/app/new/+page.svelte`, `src/lib/server/dashboard/projects-home.ts` | missing — — |
| Start menu pages: settings, account, shortcuts, feedback, plugins, plan | start-screen logo menu pages | `LogoMenu.svelte`, `FeegaSettings.svelte` | partial — pages drawn; plugins/connect/memory/apps/routines not connected — `feega/src/start.blood`, `area-start.js` |
| Start menu open/close + Escape | logo menu toggle/close | `open-panels.ts`, `escape-layer.ts` | done — `feega/web/area-start.js`, `feega/src/start.blood` |
| First run findings state | findings list before starting | `FirstRunFace.svelte`, `checks` | partial — empty message says checks not connected — `feega/src/start.blood` |
| Post-first-run profile scheduler (idle/visible/answered/sent) | profile ask timing | `ProfileAsk.svelte`, `first-run.svelte.ts` | done — `feega/web/area-start.js` |
| Notices email signup sent state | email signup card | `Notices.svelte` | done — `feega/src/start.blood`, `area-start.js` |

## Shortcuts

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Send chat message with Enter | Enter in composer | `AiPanel.svelte` | done — `feega/src/talk.blood` |
| Clear selection with Escape | Escape | `selection.ts`, `escape-layer.ts` | done — `feega/src/main.blood`, `right.blood` |
| Zoom with ⌘/Ctrl +, -, 0 | keyboard zoom | `canvas-view.ts`, `zoom-hold.ts` | done — `feega/web/embeds.js` |
| Undo / redo with ⌘Z / ⇧⌘Z | editor undo/redo | `shortcuts-list.ts`, `editor-mode.ts` | done — `feega/web/area-page.js`, `feega/src/right.blood` |
| Ask Feego with ⌘K | quick ask shortcut | `shortcuts-list.ts`, `QuickAsk.svelte` | missing — — |
| Back / forward with ⌘[ / ⌘] | tab navigation shortcuts | `shortcuts-list.ts`, `WorkTabs.svelte` | missing — — |
| Reload with ⌘R | reload shortcut | `shortcuts-list.ts`, `App.svelte` | missing — — |
| Switch mode with P / D / N | editor mode keys | `shortcuts-list.ts`, `editor-mode.ts` | missing — — |
| Switch device with 1 / 2 / 3 / 4 | device keys | `shortcuts-list.ts`, `sizes.ts` | missing — — |
| Toggle controls with ⌘\\ and layers with ⇧⌘\\ | side/layers shortcuts | `shortcuts-list.ts`, `App.svelte` | missing — — |
| Toggle badges with ⇧I | badges shortcut | `shortcuts-list.ts`, `BadgesToggle.svelte` | missing — — |
| Open Swipes with ⌥S and Compare with ⌥C | swipes/compare shortcuts | `shortcuts-list.ts`, `SwipesFeed.svelte`, `CompareView.svelte` | missing — — |
| Close/reopen tab with ⌘W / ⇧⌘T | tab shortcuts | `LogoMenu.svelte`, `WorkTabs.svelte` | missing — — |
| Switch project ⇧⌘O, hide rail ⌘., settings ⌘, | logo shortcuts | `LogoMenu.svelte`, `desktop/src/main/menu.ts` | missing — — |
| Open shortcuts list page (8 logo shortcuts) | Logo menu → shortcuts | `LogoMenu.svelte`, `shortcuts-list.ts` | partial — page exists with old 8 rows — `feega/src/rail.blood`, `start.blood`, `area-rail.js` |
| Escape / key handling in menus and dialogs | escape layer | `escape-layer.ts` | partial — escape in rail, git, comments, imports, changes, flows, doc; not all menus — `feega/src/*.blood` |
| Enter commits sheet/inspector fields | inline field commit | `Field.svelte`, `PropRow.svelte` | done — `feega/src/sheet.blood`, `inspector.blood`, `start.blood` |
| Escape closes play/full screen | play view escape | `PlayView.svelte`, `canvas-view.ts` | done — `feega/web/embeds.js` |
| Comment pick shortcut (C) | select element and press C | `comments.ts`, `App.svelte` | missing — text mentions C; no key handler — `feega/src/comments.blood` |

## Desktop-only host features

| What a user can do | How in the real app | Source | State + Blood |
|---|---|---|---|
| Native Electron shell that hosts the Blood UI and the engine | BrowserWindow, WebContentsView, single instance, app menu | `desktop/src/main/main.ts`, `desktop/src/main/tabs.ts` | partial — Tauri window, static host, engine spawn; no single instance or app menu — `desktop/src/main.rs`, `host.rs`, `engine.rs` |
| Open a folder through the system folder picker | PickFolder / OpenFolder dialog | `desktop/src/main/main.ts`, `open-plan.ts` | partial — Mac app: picker from the start screen; picker click untested — `pages_mac.m` |
| Drop one or more folders onto the window to open them | FoldersDropped handler | `desktop/src/main/folder-drop.ts`, `main.ts` | partial — Mac app: first dropped folder opens, others ignored; real Finder drag untested — `pages_mac.m` |
| Open a folder from argv / launch at cwd / first launch | launchPlan and launch candidates | `desktop/src/main/first-launch.ts`, `open-plan.ts` | partial — Mac app: argv folder, else last project if its folder exists, else start screen; no cwd fallback — `pages_mac.m` |
| Create a new project: name, stack, template, scaffold, install deps, open | projectCreator and scaffold | `desktop/src/main/project-creator.ts`, `main.ts`, `cli/lib/scaffold/scaffold.ts` | missing — — |
| Clone a cloud project from account | CloneProject and account projects | `desktop/src/main/account-projects.ts`, `main.ts` | missing — — |
| Tabs per folder: open, switch, close, retry, restore last session | tabHost and last session | `desktop/src/main/tabs.ts`, `last-session.ts` | missing — — |
| Run the bundled `npx feega` launcher per tab | cli-process / cli-electron / cli-env | `desktop/src/main/cli-process.ts`, `cli-electron.ts`, `cli-env.ts` | partial — launches one `npx/dist/cli.cjs` for launch folder — `desktop/src/engine.rs` |
| Start the user's app: detect framework/command/port, run dev server | dev-server and run plan | `inspect/src/host/dev-server.ts`, `dev-proxy.ts` | partial — delegated to npx CLI; no host controls — `desktop/src/engine.rs` |
| Auto-install dependencies, trust/consent, keep server alive, stop server | dev server install policy and stop | `host/dev-server.ts`, `install-policy.ts`, `server-stop.ts` | partial — CLI/engine handles startup; host stops on exit; keep-alive setting exists — `desktop/src/engine.rs`, `feega/src/rail.blood` |
| Show dev server logs, errors, failure report, diagnosis, retry | dev log/output/report/diagnosis | `host/dev-log.ts`, `dev-output.ts`, `install-report.ts`, `diagnosis.ts` | missing — — |
| Preview the user's app through the dev proxy (origins, cookies, bridge, page guard) | dev proxy and preview headers | `host/dev-proxy.ts`, `preview-headers.ts`, `desktop/src/main/page-guard.ts` | partial — iframes load engine URL; static host proxies only WebSocket — `desktop/src/host.rs`, `feega/web/embeds.js` |
| Static fallback server before dev server is up | static-dev | `inspect/src/host/static-dev.ts` | missing — — |
| Native application menu: Settings…, Wake settings…, Check for Updates…, Feega Cloud toggle, About/Hide/Quit, Edit, Window, Diagnostics trace | Electron Menu | `desktop/src/main/menu.ts`, `main.ts` | missing — — |
| Tray menu: running agent, ready proposals, pause 1h/until tomorrow/resume, Wake settings, Quit | wakeTray and tray model | `desktop/src/main/tray.ts`, `tray-model.ts`, `main.ts` | missing — — |
| Dock badge for waiting approvals / daily report | dockBadge | `desktop/src/main/dock-badge.ts`, `main.ts` | missing — — |
| System notifications: agent alerts, permission alerts, proposal alerts, daily report | Notification and alert hosts | `desktop/src/main/alerts.ts`, `proposal-alerts.ts`, `main.ts` | missing — — |
| Updates: background check every 6h, download/verify, install on quit/now, notice, manual check | update controller and menu | `desktop/src/main/updates/controller.ts`, `menu.ts`, `types.ts` | missing — — |
| Deep links feega://signin and feega://open?repo=…&branch=…; single-instance forwarding | deep link handlers | `desktop/src/main/deep-link.ts`, `main.ts` | missing — — |
| Sign-in session storage with safeStorage; sign out; account API | account store/session and browser sign-in | `desktop/src/main/account.ts`, `account-session.ts`, `host/chrome-session/sign-in.ts` | missing — — |
| Teams/account projects API and team switching in desktop | team API and host | `desktop/src/main/team-api.ts`, `main.ts`, `host/teams-host.ts` | missing — — |
| Wake settings / phone reachability / pairing relay | wake tray, wake window, phone host | `desktop/src/main/wake-window.ts`, `wake-data.ts`, `host/phone/phone-server.ts` | missing — — |
| Share over P2P/relay from packaged desktop app | share host and packaged datachannel | `host/share/share-host.ts`, `desktop/scripts/after-pack.cjs`, `desktop/README.md` | missing — — |
| Page screenshot, capture snap, save PNG, reveal saved file | page-shot and save-png IPC | `desktop/src/main/page-shot.ts`, `save-png.ts`, `main.ts` | missing — — |
| Open external URLs in system browser (allowlist) and copy to clipboard | shell open and clipboard IPC | `desktop/src/main/shell-links.ts`, `main.ts` | partial — webviews use `globalThis.open` and `navigator.clipboard`; no desktop IPC allowlist — `feega/web/area-*.js`, `desktop/src/host.rs` |
| Full-screen sync, immersive mode, native chat chrome/layout | full-screen sync and platform rows | `desktop/src/main/full-screen-sync.ts`, `platform.ts`, `tabs.ts` | missing — — |
| Login-shell PATH, Node runtime check, command execution | login path and node check | `desktop/src/main/login-path.ts`, `node-check.ts` | partial — node found in fixed paths; no login-shell PATH — `desktop/src/engine.rs` |
| First project / reopen last session / workspace memory / desk state | first project, last session, desk, store | `desktop/src/main/first-project.ts`, `last-session.ts`, `desk.ts`, `store.ts` | missing — — |
| Project arrival, local repo detection, project icon and info | arrival, local repo, project info, icon | `desktop/src/main/arrival.ts`, `local-repo.ts`, `project-info.ts`, `project-icon.ts` | missing — — |
| Keep computer awake while agents work | awake blocker | `desktop/src/main/awake-blocker.ts`, `host/awake` | missing — — |
| Watch the editor for crashes / faults, retry, click-watch | editor watch/faults/retries/click-watch | `desktop/src/main/editor-watch.ts`, `editor-faults.ts`, `retries.ts`, `click-watch.ts` | missing — — |
| Telemetry/trace diagnostics and debug settings | diagnostics and trace log | `desktop/src/main/diagnostics.ts`, `trace-log.ts` | missing — — |
| Dark native theme and app fonts/media/chrome | nativeTheme and app assets | `desktop/src/main/main.ts`, `desktop/src/renderer/fonts.css` | partial — dark window background; no native theme/fonts chrome — `desktop/src/main.rs` |
| Stop engine when the app quits / free port / host proxy | engine lifecycle | `desktop/src/main/main.ts`, `desktop/src/main/engine.ts` | done — stop on exit, free port, local host — `desktop/src/main.rs`, `engine.rs`, `host.rs` |
| Failure alert dialog when launch fails | alert/error dialog | `desktop/src/main/main.ts`, `dialog.ts` | done — `desktop/src/main.rs`, `dialog.rs` |
| macOS frame-rate unlock | webview frame rate | `desktop/src/main/main.ts` | done — `desktop/src/main.rs` |

## Counts

| State | Rows |
|---|---:|
| done | 125 |
| partial | 150 |
| missing | 168 |
| total | 443 |

## Inspector and changes: state seen, open faults

Checked on a copied plain-CSS project, Blood web, pen tool.

Works: text (Enter), size, colour, padding write the file; the changes tab (via the tab "+" menu) lists each edit; revert one and revert all leave the file identical to the start, once the `area-pagelist.js` send guard is removed.

Open:
- `area-pagelist.js` `installSend`: `busy` guard drops every send made inside a send, so every `changes-local` op (revert, undo-one, checkpoint-now, git-refresh) never reaches the engine.
- The sheet stays open over other tabs (changes) and clicks there change the selection. Dev closes it.
- Duplicate ANIMATIONS and EVENTS blocks at the bottom of the sheet: `wiring_section` and `animations_section` in `inspector.blood` repeat what `motion_sections` in `motion_ui.blood` draws. Remove the two calls in `inspector_props`.
- The row title `color added: #ff0000">Hello plain</h1>` comes from the engine summary; not compared with dev.
- 1024: the "editing: Desktop" select is 11 px too wide ("This element" clipped); `elements_breakpoint_bar`, `scope_bar`.
- Tailwind run not done. Table A1 against dev not done. Dev pointer tool and `canRedo` not checked.
