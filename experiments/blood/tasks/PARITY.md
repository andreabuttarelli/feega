# PARITY — the desktop app, and where Blood stands

Read from the sources on 27/12/2026. Real-app paths are repo-relative (`inspect/src/webview/…`, `inspect/src/…`, `desktop/src/main/…`, `src/…`, `packages/…`). State is judged only in `feega/src` + `feega/web` on this branch.

- **done** — traced end to end in Blood code: drawn control → engine message (`feega/web/engine.js` or `feega/web/embeds.js`) → Blood state → reply → redraw, against the real engine.
- **partial** — Blood has UI, state or part of the message path, but a user cannot complete the action (unwired, unreachable, read-only, one piece stubbed).
- **missing** — no Blood implementation.

Notes that apply across tables:

- `feega/src/start.blood` + `feega/web/area-start.js` draw home, first run, profile, support, notices, menus and settings, but nothing sets `Start.open` (no `open` row ever reaches `Start.hear`), so the start screen is never shown.
- `feega/src/tree.blood` draws pages, layers, components and library, but `tree_pane` is not mounted by `main.blood` or `panels.blood`.
- `main.blood`'s older `chat`, `element`, `layers`, `dock`, `canvas` and `left.blood`'s `left_chat` are dead code: `app_body` mounts `talk_pane` + `right_pane`.
- `add`, `checks`, `doc`, `flows`, `git`, `history`, `inspector`, `page`, `rail`, `share`, `sheet`, `views` are stubs; there is no Blood file for boards, comments, data, CMS, import or publish; settings, account, home and shortcuts exist only inside `feega/src/start.blood`, and the desktop host has no Blood code.
- Blood reaches an already-running engine over WebSocket (`feega/web/engine.js`, with `feega/web/serve.mjs` proxying the host socket). Nothing in Blood launches the engine or the user's app.

## Shell

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the left rail with Feega mark, project tile, add, phone and account | rail at the far left; tiles switch project, open menu, open add | `inspect/src/webview/App.svelte`, `inspect/src/webview/ModeRail.svelte`, `inspect/src/webview/SideRail.svelte` | partial |
| Show the current project name and initials | project tile and chat header show project name; rail tile shows initials | `inspect/src/webview/ChatHeader.svelte`, `inspect/src/webview/SideRail.svelte` | done |
| Open the logo menu (settings, plan, agent, sign-in, plugins, memory, apps, routines, what's new, help, shortcuts, feedback) | click the Feega mark in the rail | `inspect/src/webview/LogoMenu.svelte`, `inspect/src/webview/FeegaMenu.svelte` | missing |
| Switch editor place / mode from the rail (Design, Content, Data, Flows, Boards) | rail mode buttons | `inspect/src/webview/ModeRail.svelte`, `inspect/src/webview/editor-mode.ts`, `inspect/src/webview/app-mode.ts` | missing |
| See working / waiting / news badges on rail modes and pins | badge on mode buttons; pins with drag, unpin, reorder | `inspect/src/webview/ModeRail.svelte`, `inspect/src/webview/nav-pins.ts`, `inspect/src/webview/agent-status.ts` | missing |
| Hide / show the side rail | ⌘. or side toggle | `inspect/src/webview/SideToggle.svelte`, `inspect/src/webview/App.svelte` | missing |
| Switch project from the project menu (open, recent, cloud, new, search, status) | project tile / ⇧⌘O opens project dropdown | `inspect/src/webview/ProjectMenu.svelte`, `inspect/src/webview/ProjectDropdown.svelte`, `inspect/src/webview/project-menu.ts`, `inspect/src/webview/desk-state.svelte.ts` | missing |
| Open the work-tab strip: page, views, add, search/pick entries, recent closed, close/reopen | top tab bar plus and tab controls | `inspect/src/webview/WorkTabs.svelte`, `inspect/src/webview/TabBar.svelte`, `inspect/src/webview/ScrollTabs.svelte`, `inspect/src/webview/tab-bar.ts` | missing |
| Tab context menu: split right/below, duplicate, pin, detach, close others, reopen | right-click a tab | `inspect/src/webview/WorkTabs.svelte`, `inspect/src/webview/TabActions.svelte` | missing |
| Navigate back / forward / reload in the open view | tab actions and shortcuts | `inspect/src/webview/TabActions.svelte`, `inspect/src/webview/WorkTabs.svelte` | missing |
| Drag tabs to reorder, scroll overflow tabs | drag tabs, horizontal tab scroll | `inspect/src/webview/WorkTabs.svelte`, `inspect/src/webview/tab-scroll.ts` | missing |
| Show engine/connection state | "engine not connected" when the link is down | `inspect/src/webview/App.svelte`, `inspect/src/webview/host.ts` | done |
| Show project name and branch chip in the chat header | header shows project and branch pill | `inspect/src/webview/ChatHeader.svelte`, `inspect/src/webview/FeegoBranches.svelte` | done |
| Toggle the chat column | panel button in chat header, dock message button | `inspect/src/webview/ChatColumn.svelte`, `inspect/src/webview/ChatHeader.svelte` | done |
| Multiple / expanded / floating chat windows | open chats beside or as separate windows; collapse to side | `inspect/src/webview/ChatWindows.svelte`, `inspect/src/webview/ChatWindow.svelte`, `inspect/src/webview/ExpandedChats.svelte`, `inspect/src/webview/chat-layout.ts`, `inspect/src/webview/chat-float.ts` | missing |
| Hide / show the right bar | ⌘\ or controls toggle | `inspect/src/webview/right-bar.ts`, `inspect/src/webview/App.svelte` | missing |
| Resize panes and restore pane layout | drag pane edges, double-click reset | `inspect/src/webview/pane-layout.ts`, `inspect/src/webview/PaneHead.svelte` | missing |
| Switch chat-first / classic layout | layout setting | `inspect/src/webview/App.svelte`, `inspect/src/webview/chat-layout.ts`, `inspect/src/webview/settings-state.svelte.ts` | missing |
| Open a page from the top-bar page pill (static routes) | page pill opens drop-down of routes | `inspect/src/webview/PageAddress.svelte`, `inspect/src/webview/PageMenu.svelte` | done |
| Read page title / route in the top bar for dynamic routes | title and route address bar | `inspect/src/webview/PageAddress.svelte`, `inspect/src/webview/page-title.ts` | partial |
| See live / stale status strip and work heading | LiveStrip and work header | `inspect/src/webview/LiveStrip.svelte`, `inspect/src/webview/App.svelte` | missing |
| Show document tab (editable markdown page) | open a document view in the work area | `inspect/src/webview/DocumentTab.svelte` | missing |
| Show top-level app chrome for web: app shell, nav, collection menus | web dashboard shell adapted to desktop rail/top bar | `src/routes/app/+layout.svelte`, `src/lib/components/app/AppShell.svelte`, `src/lib/components/app/AppHead.svelte` | missing |

## Canvas

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the live page in device frames on the stage | page iframe per frame, cross-origin | `inspect/src/webview/AppFrame.svelte`, `inspect/src/webview/CanvasShell.svelte` | done |
| Size the Desktop frame to the page's real height | bridge reports document height; full-height frame | `inspect/src/webview/page-height.ts`, `inspect/src/webview/CanvasShell.svelte`, `inspect/src/webview/AppFrame.svelte` | done |
| Pan the canvas: drag, wheel, shift+wheel, two-finger move | grab with hand/empty space, wheel pan, touch drag | `inspect/src/webview/CanvasShell.svelte`, `inspect/src/webview/canvas-touch.ts`, `inspect/src/webview/canvas-geometry.ts` | done |
| Zoom around the pointer with ctrl/cmd+wheel | wheel + cmd/ctrl | `inspect/src/webview/canvas-pinch.ts`, `inspect/src/webview/page-wheel.ts` | done |
| Zoom with trackpad pinch / gesture and touch pinch | pinch gesture and two-finger touch | `inspect/src/webview/pinch.ts`, `inspect/src/webview/canvas-pinch.ts`, `inspect/src/webview/canvas-touch.ts` | done |
| Zoom with cmd/ctrl +, -, 0 and fit | keyboard zoom; 0 fits | `inspect/src/webview/canvas-view.ts`, `inspect/src/webview/zoom-hold.ts` | done |
| Zoom buttons, current percentage, fit button in the canvas HUD | zoom controls in the canvas bar | `inspect/src/webview/canvas-view.ts`, `inspect/src/webview/CanvasShell.svelte` | missing |
| Switch canvas tool: hand, edit/design, interact, layers | tool dock buttons | `inspect/src/webview/editor-mode.ts`, `inspect/src/webview/App.svelte` | done |
| Toggle play/preview (use the page for real) | dock play / page mode switch | `inspect/src/webview/PageModeSwitch.svelte`, `inspect/src/webview/PlayView.svelte`, `inspect/src/webview/page-mode.ts` | missing |
| Add another device frame (Tablet, Desktop XL, custom) | device menu adds frames on stage | `inspect/src/webview/DeviceBar.svelte`, `inspect/src/webview/sizes.ts`, `inspect/src/webview/DeviceChrome.svelte` | missing |
| Change device size / width / rotate | device menu: width field, preset sizes, rotate | `inspect/src/webview/DeviceBar.svelte`, `inspect/src/webview/sizes.ts` | missing |
| Remove / arrange frames, drag frame edges | stage handles, frame reorder/resize | `inspect/src/webview/PagesCanvas.svelte`, `inspect/src/webview/canvas-live.ts` | missing |
| Switch breakpoint / breakpoint bar | breakpoint bar above frame | `inspect/src/webview/BreakpointBar.svelte`, `inspect/src/host/breakpoints.ts` | missing |
| Switch page scheme / theme (light, dark, more themes) | SchemeToggle menu | `inspect/src/webview/SchemeToggle.svelte`, `inspect/src/webview/theme-pick.ts` | missing |
| Switch page state (hover, focus, active, forced) | PageStateSwitch and ForcedStateFrame | `inspect/src/webview/PageStateSwitch.svelte`, `inspect/src/webview/ForcedStateFrame.svelte`, `inspect/src/webview/page-states.ts` | missing |
| Show / switch page variants band | VariantBand on stage | `inspect/src/webview/VariantBand.svelte`, `inspect/src/host/variant-page.ts`, `inspect/src/webview/page-variant-menu.ts` | missing |
| Edit route / search pages / parameter chips / example values / 404 / error page | PageAddress editable path with param popovers and samples | `inspect/src/webview/PageAddress.svelte`, `inspect/src/webview/SampleMenu.svelte`, `inspect/src/webview/params-bar.ts`, `inspect/src/webview/sample-values.ts` | missing |
| Add a route from the address bar | enter a new path | `inspect/src/webview/PageAddress.svelte`, `inspect/src/webview/app-address.ts` | missing |
| Page menu (more page options, ask agents to review, delete, frame options) | PageMenu / page more button | `inspect/src/webview/PageMenu.svelte`, `inspect/src/webview/pages-menu.svelte.ts` | missing |
| Show hover outline before selecting | PickBox on hover | `inspect/src/webview/PickBox.svelte`, `inspect/src/webview/selection.ts` | missing |
| Show selection breadcrumb label | PickTags / breadcrumb above selected element | `inspect/src/webview/PickTags.svelte`, `inspect/src/webview/Breadcrumb.svelte` | done |
| Show spacing bars / section labels / translation badge / missing font / impact label | overlays on the live page | `inspect/src/webview/SpacingBars.svelte`, `inspect/src/webview/SectionLabels.svelte`, `inspect/src/webview/TranslationBadge.svelte`, `inspect/src/webview/MissingFont.svelte`, `inspect/src/webview/ImpactLabel.svelte` | missing |
| Element tabs (HTML / source / props) around selection | ElementTabs | `inspect/src/webview/ElementTabs.svelte`, `inspect/src/webview/source-info.ts` | missing |
| Structure menu: wrap, reorder, duplicate, delete, retag | context/structure menu on selection | `inspect/src/webview/StructureMenu.svelte`, `inspect/src/webview/structure-menu.ts` | missing |
| Preview an edit before applying ("this element only", cancel) | PreviewBar and preview gate | `inspect/src/webview/PreviewBar.svelte`, `inspect/src/webview/preview-gate.ts`, `inspect/src/webview/preview-load.ts` | missing |
| Live reload / updating picture / stale page state | LiveStrip and page reload status | `inspect/src/webview/LiveStrip.svelte`, `inspect/src/webview/canvas-live.ts`, `inspect/src/webview/canvas-stale.ts` | missing |
| See agent and peer collaboration on canvas: cursors, flash, follow pill/ask, avatars | AgentCursors, AgentFlash, FollowPill, FollowAsk, PeerLayer, PeerAvatars | `inspect/src/webview/AgentCursors.svelte`, `inspect/src/webview/AgentFlash.svelte`, `inspect/src/webview/FollowPill.svelte`, `inspect/src/webview/FollowAsk.svelte`, `inspect/src/webview/PeerLayer.svelte`, `inspect/src/webview/PeerAvatars.svelte` | missing |
| Plugin overlay and plugin popovers on canvas | PluginOverlay / PluginPopover | `inspect/src/webview/PluginOverlay.svelte`, `inspect/src/webview/PluginPopover.svelte` | missing |
| Drag elements on the canvas: flick/pan inertia, snapping | canvas flick and snap logic | `inspect/src/webview/canvas-flick.ts`, `inspect/src/webview/snap.ts` | missing |
| Drag and drop to reorder / insert on the page | insert-drop and structure drop targets | `inspect/src/webview/insert-drop.ts`, `inspect/src/webview/structure-menu.ts` | missing |
| Double-click text to edit in place | double-click edit on live page | `inspect/src/webview/double-click-edit.ts`, `inspect/src/webview/in-page.ts` | missing |
| Take page snapshots / frame capture | page snapshot and canvas shot | `inspect/src/webview/page-snapshot.ts`, `inspect/src/webview/canvas-shot.ts`, `inspect/src/webview/canvas-capture.ts` | missing |
| Sync selection with the code editor (VS Code) | selection-sync host | `inspect/src/host/selection-sync.ts` | missing |

## Selection

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Click an element on the live page to select it | click in edit mode; pick comes from page bridge | `inspect/src/webview/selection.ts`, `inspect/src/webview/page-bridge.ts` | done |
| See the selected element outlined with its name/crumbs | PickBox and label on overlay | `inspect/src/webview/PickBox.svelte`, `inspect/src/webview/PickTags.svelte` | done |
| Clear selection with Escape or clicking empty stage | Escape / pointer down outside frames | `inspect/src/webview/selection.ts`, `inspect/src/webview/escape-layer.ts` | done |
| Hover highlight and cursor preview | hover pick box | `inspect/src/webview/selection.ts`, `inspect/src/webview/PickBox.svelte` | missing |
| Walk parents/children from the selection (breadcrumb, pick tags) | click breadcrumb parts and tags | `inspect/src/webview/Breadcrumb.svelte`, `inspect/src/webview/PickTags.svelte` | missing |
| Cycle overlapping / nested elements (depth select) | repeated click / modifier cycle | `inspect/src/webview/selection.ts`, `inspect/src/webview/focus.ts` | missing |
| Multi-select several elements | shift-click and selection list; multi-props edits | `inspect/src/webview/selection-keys.ts`, `inspect/src/webview/multi-props.ts` | missing |
| Select from the Layers tree | click a layer row selects on page | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | partial |
| Select component instance vs main component; select all instances | component selection / handles | `inspect/src/webview/ComponentArea.svelte`, `inspect/src/webview/component-mount.ts` | missing |
| Skip / enter locked or hidden layers while picking | focus/selection keys | `inspect/src/webview/selection-keys.ts`, `inspect/src/webview/focus.ts` | missing |
| Select via keyboard (Tab, arrows) | selection keys | `inspect/src/webview/selection-keys.ts` | missing |
| Selection follows an agent / reveal element an agent points at | FollowPill, agent focus | `inspect/src/webview/agent-focus.svelte.ts`, `inspect/src/webview/FollowPill.svelte`, `inspect/src/webview/agent-place.ts` | missing |
| Copy / paste / duplicate / delete via keys and menu | selection keys and structure menu | `inspect/src/webview/selection-keys.ts`, `inspect/src/webview/StructureMenu.svelte` | missing |
| Edit selected text inline | double-click text editing | `inspect/src/webview/double-click-edit.ts` | missing |
| Select element for commenting on a page | comment target mode | `inspect/src/webview/comments.ts`, `inspect/src/webview/snapshot-target.ts` | missing |

## Properties

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Show the properties inspector for the selected element | right inspector panel in edit mode | `inspect/src/webview/Properties.svelte`, `inspect/src/webview/PropFields.svelte` | partial |
| Edit the element's text | text field / content | `inspect/src/webview/Properties.svelte`, `inspect/src/webview/Field.svelte` | partial |
| Edit width / height / min / max sizes | size fields (units supported) | `inspect/src/webview/PropFields.svelte`, `inspect/src/webview/units.ts` | partial |
| Edit spacing: margin, padding, gaps | spacing fields | `inspect/src/webview/PropFields.svelte`, `inspect/src/webview/PropRow.svelte` | partial |
| Edit position / offsets | offset box | `inspect/src/webview/Properties.svelte` | missing |
| Edit layout: display, flex/grid, align, justify | property rows | `inspect/src/webview/Properties.svelte`, `inspect/src/webview/prop-widgets.ts` | missing |
| Edit typography: font, size, weight, line-height, letter-spacing, align, colour | typography rows and font picker | `inspect/src/webview/PropFields.svelte`, `inspect/src/webview/FontPicker.svelte` | partial |
| Edit radius | radius field | `inspect/src/webview/PropFields.svelte` | partial |
| Edit fills: solid/gradient, image URL/upload, size, repeat, position | FillList and colour picker | `inspect/src/webview/FillList.svelte`, `inspect/src/webview/ColorPicker.svelte`, `inspect/src/webview/fills.ts` | partial |
| Edit shadows/drop shadow/inner/text shadow/effects | ShadowList | `inspect/src/webview/ShadowList.svelte`, `inspect/src/webview/shadows.ts` | missing |
| Edit opacity, transforms, filters, backgrounds | property rows | `inspect/src/webview/Properties.svelte` | missing |
| Edit classes / Tailwind / CSS rules | ClassesSection and class view | `inspect/src/webview/ClassesSection.svelte`, `inspect/src/webview/classes-state.svelte.ts`, `inspect/src/webview/class-view.ts` | missing |
| Edit attributes (src, alt, href, data, replace image) | Attributes section | `inspect/src/webview/Attributes.svelte`, `inspect/src/webview/attribute-fields.ts` | missing |
| Edit links/interactions (target, new tab, same page) | Interactions section | `inspect/src/webview/Interactions.svelte`, `inspect/src/webview/wiring-state.svelte.ts` | missing |
| Manage state styles (normal/hover/focus/active) | state switch and override dots | `inspect/src/webview/StateSwitch.svelte`, `inspect/src/webview/PropRow.svelte` | missing |
| Edit variants (create variant, edit variant styles, locks) | VariantsSection | `inspect/src/webview/VariantsSection.svelte`, `inspect/src/webview/variants-section.ts` | missing |
| Edit motion (trigger, delay, duration, replay) | MotionSection | `inspect/src/webview/MotionSection.svelte`, `inspect/src/webview/motion-state.svelte.ts`, `inspect/src/webview/motion-section.ts` | missing |
| Edit animations / timeline / easing curves | AnimationsSection, EasingEditor | `inspect/src/webview/AnimationsSection.svelte`, `inspect/src/webview/EasingEditor.svelte`, `inspect/src/webview/motion-timeline.ts`, `inspect/src/webview/motion-curves.ts` | missing |
| Edit component props and params | ComponentProps / ComponentParams | `inspect/src/webview/ComponentProps.svelte`, `inspect/src/webview/ComponentParams.svelte`, `inspect/src/webview/component-props.ts` | missing |
| Edit plugin sections in the inspector | PluginSections | `inspect/src/webview/PluginSections.svelte` | missing |
| Edit wiring / variables / data bindings | wiring controls and env values | `inspect/src/webview/wiring-state.svelte.ts`, `inspect/src/webview/prop-env.ts`, `inspect/src/webview/wiring-view.ts` | missing |
| Replace / choose fonts (and load project fonts) | FontPicker, font controls | `inspect/src/webview/FontPicker.svelte`, `inspect/src/webview/fonts.ts` | missing |
| Copy / paste / reset property values to normal | property actions | `inspect/src/webview/PropRow.svelte`, `inspect/src/webview/normal-value.ts` | missing |
| Edit several selected elements at once | multi-props | `inspect/src/webview/multi-props.ts`, `inspect/src/webview/prop-edit.ts` | missing |
| Undo/redo a property edit from the inspector | edit feedback/undo in the field | `inspect/src/webview/prop-edit.ts`, `inspect/src/webview/live-props.svelte.ts` | missing |
| Tap target warning card with "Grow to 44px" | element sheet warns and grows | `inspect/src/webview/ElementIssues.svelte`, `inspect/src/webview/site-issues.ts` | partial |

## Chat

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the chat column with Feego face and composer | left chat panel; face opens menu | `inspect/src/webview/ChatColumn.svelte`, `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/ChatFooter.svelte` | done |
| Send a message to the selected agent | type and Enter / send | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/ai-state.svelte.ts` | done |
| Pick an installed agent/provider | face menu → provider list | `inspect/src/webview/AgentMenu.svelte`, `inspect/src/webview/ProviderChoice.svelte` | done |
| See missing agents / install or connect an agent / copy install command | provider menu shows not-installed agents and install guidance | `inspect/src/webview/AgentMenu.svelte`, `inspect/src/webview/ProviderChoice.svelte`, `inspect/src/webview/AgentMenuRow.svelte` | missing |
| Send is blocked with a clear reason when no agent, no engine or no credits | composer blocked state | `inspect/src/webview/ChatFooter.svelte`, `inspect/src/webview/ai-state.svelte.ts` | done |
| Pick model (with search) | face menu → model | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/AgentMenu.svelte` | done |
| Pick reasoning/effort | face menu → reasoning | `inspect/src/webview/AgentMenu.svelte`, `inspect/src/webview/AgentMenuRow.svelte` | done |
| Pick "asks me" policy | face menu → asks me (every time, big things, never, plan) | `inspect/src/webview/AgentMenu.svelte`, `inspect/src/webview/FeegoAsks.svelte` | done |
| Switch chats / start a new chat | face menu → chats | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/AgentMenu.svelte` | done |
| Rename / delete / search chats | chat list actions and search | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/chat-list.ts` | missing |
| Queue: see next messages and remove / edit one | queue rows above composer | `inspect/src/webview/AiPanel.svelte`, `inspect/src/host/ai/message-queue.ts` | partial |
| Stop a busy reply | stop button while working | `inspect/src/webview/ChatFooter.svelte`, `inspect/src/webview/ai-state.svelte.ts` | done |
| Retry after an error / interruption | Retry chip on error | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/ai-state.svelte.ts` | done |
| See live activity line ("Editing x…", "Running a command…", "Thinking…") | activity line under the turn | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/chat-activity.ts`, `inspect/src/webview/WorkingDot.svelte` | done |
| Expand turn steps ("looked at N files", changed files) | steps and changes disclosures | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/ai-view.ts` | done |
| View per-tool rows, commands, diffs, thoughts and plan checklist | tool cards, diff view, thinking blocks, plan rows | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/DiffView.svelte`, `inspect/src/webview/ai-diff.ts`, `inspect/src/webview/ai-view.ts` | missing |
| Answer a permission card (allow, not now, always) | inline permission card | `inspect/src/webview/FeegoAsks.svelte`, `inspect/src/webview/ai-state.svelte.ts` | done |
| Feego asks / quick ask (⌘K) and proactive prompts | FeegoAsks and QuickAsk | `inspect/src/webview/FeegoAsks.svelte`, `inspect/src/webview/QuickAsk.svelte`, `inspect/src/webview/quick-ask-state.svelte.ts` | missing |
| See credits balance / usage and top up when out | credits line and buy link; usage line | `inspect/src/webview/ChatFooter.svelte`, `inspect/src/webview/AgentSummary.svelte`, `inspect/src/webview/ai-state.svelte.ts` | partial |
| See context usage meter | context usage popover in footer | `inspect/src/webview/ChatFooter.svelte`, `inspect/src/webview/context-usage.ts` | missing |
| Upgrade notice and switch agent | upgrade line with Switch/Retry | `inspect/src/webview/ai-state.svelte.ts`, `inspect/src/webview/AgentMenu.svelte`, `inspect/src/webview/upgrade-line.ts` | done |
| Add attachments: picture, file, screenshot, selected element | add menu in composer; image picker | `inspect/src/webview/AiPanel.svelte`, `inspect/src/webview/ai-images.ts`, `inspect/src/webview/file-pick.ts` | missing |
| Paste images / files; pasted text as chip | pasted dialog and paste handling | `inspect/src/webview/PastedDialog.svelte`, `inspect/src/webview/pasted-composer.svelte.ts`, `inspect/src/webview/ai-pasted.dom.test.ts` | partial |
| Voice: talk, dictation, mic, consent/download | TalkButton, MicButton, VoiceRing, VoiceConsent | `inspect/src/webview/TalkButton.svelte`, `inspect/src/webview/MicButton.svelte`, `inspect/src/webview/VoiceRing.svelte`, `inspect/src/webview/VoiceConsent.svelte`, `inspect/src/webview/voice-talk.svelte.ts` | missing |
| Connect apps / connectors | ConnectorsDialog | `inspect/src/webview/ConnectorsDialog.svelte`, `inspect/src/webview/ConnectorsButton.svelte`, `inspect/src/webview/connectors.svelte.ts` | missing |
| Agent settings: name, role, provider, instructions, chat detail, delete | AgentSettings panel | `inspect/src/webview/AgentSettings.svelte`, `inspect/src/webview/agent-configs.ts` | missing |
| Agent memory: notes, allow/deny items, recent changes | AgentMemory panel | `inspect/src/webview/AgentMemory.svelte`, `inspect/src/memory/memory-ops.ts` | missing |
| Agent tools list and search | AgentTools | `inspect/src/webview/AgentTools.svelte`, `inspect/src/webview/agent-tools-view.ts` | missing |
| Agent roster / what agents did / agent rail | AgentRail, AgentSummary, AgentAvatar | `inspect/src/webview/AgentRail.svelte`, `inspect/src/webview/AgentSummary.svelte`, `inspect/src/webview/AgentAvatar.svelte`, `inspect/src/webview/roster.svelte.ts` | missing |
| Branch chip in chat and switch branch from chat | FeegoBranches and BranchMenu | `inspect/src/webview/FeegoBranches.svelte`, `inspect/src/webview/BranchMenu.svelte` | partial |
| Background agents indicator and run banner | BackgroundIndicator, RunBanner, agent runs | `inspect/src/webview/BackgroundIndicator.svelte`, `inspect/src/webview/RunBanner.svelte`, `inspect/src/webview/agent-status.ts` | missing |
| Skill proposals, agent/transcript import review | SkillProposals, ImportedTranscript, AgentImport* | `inspect/src/webview/SkillProposals.svelte`, `inspect/src/webview/ImportedTranscript.svelte`, `inspect/src/webview/AgentImportAsk.svelte`, `inspect/src/webview/AgentImportList.svelte`, `inspect/src/webview/AgentImportReview.svelte` | missing |
| Chat markdown, code blocks, links in replies | rendered markdown and code blocks | `inspect/src/webview/ai-markdown.ts`, `inspect/src/webview/code-blocks.ts` | missing |
| Peer messages and message refused reason | peer rows and error reason in transcript | `inspect/src/webview/ChatColumn.svelte`, `inspect/src/webview/ai-view.ts` | done |
| Feego branch / worktree switching from chat footer | FeegoBranches and chat worktree selector | `inspect/src/webview/FeegoBranches.svelte`, `inspect/src/webview/chat-worktree.ts` | missing |
| Chat detail modes (conversation / steps / full) | chat detail setting changes what the thread shows | `inspect/src/webview/chat-detail.svelte.ts`, `inspect/src/chat-detail.ts` | partial |

## Layers

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the Layers panel over the stage | Layers tool / panel in edit mode | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/PagesAndLayers.svelte`, `inspect/src/webview/LayersHead.svelte` | partial |
| See the page DOM tree with depth and names | LayersTree fed by page bridge tree | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts`, `inspect/src/webview/page-bridge.ts` | partial |
| Fold / unfold layer branches (and remember open state) | chevrons on layer rows | `inspect/src/webview/layers-strip.svelte.ts`, `inspect/src/webview/layer-state.ts` | partial |
| Select a layer and select the element on page | click layer row | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | partial |
| Hover layer highlights element on page | layer hover preview | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | missing |
| Hide / show and lock / unlock layers | layer row actions | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-icons.ts` | missing |
| Rename layer / class | layer row edit | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | missing |
| Reorder layers, delete, wrap | drag layers / layer menu | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | missing |
| Component instances, main components and detach in layers | component rows and actions | `inspect/src/webview/LayersTree.svelte`, `inspect/src/webview/layer-state.ts` | missing |
| Search layers | search field | `inspect/src/webview/SearchField.svelte`, `inspect/src/webview/layer-state.ts` | missing |
| Layers strip in the classic column layout | LayersStrip and resize | `inspect/src/webview/LayersStrip.svelte`, `inspect/src/webview/layers-strip.svelte.ts`, `inspect/src/webview/layers-width.ts` | missing |

## Pages

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the Pages list/tree (routes grouped, dynamic flags) | PagesList / PagesAndLayers | `inspect/src/webview/PagesList.svelte`, `inspect/src/webview/PagesAndLayers.svelte`, `inspect/src/webview/pages.ts`, `inspect/src/webview/pages-tree.ts` | partial |
| Switch page from the Pages list | click a page row | `inspect/src/webview/PagesList.svelte`, `inspect/src/webview/pages.ts` | partial |
| Open a dynamic/parameterized page and choose example values | parameter chips and sample values | `inspect/src/webview/PageAddress.svelte`, `inspect/src/webview/params-bar.ts`, `inspect/src/webview/sample-values.ts` | missing |
| Create a new page (route, start from blank / library) | New page form | `inspect/src/webview/NewPage.svelte`, `inspect/src/webview/NewPageCta.svelte`, `inspect/src/webview/page-form.ts` | partial |
| Add a web page from an external URL | AddWebPage dialog | `inspect/src/webview/AddWebPage.svelte`, `inspect/src/webview/external-pages.ts` | missing |
| Edit page form: title, description, social image, alt, video, lock/unlock | PageForm | `inspect/src/webview/PageForm.svelte`, `inspect/src/webview/page-form.ts` | missing |
| Page hub: page details, where it sits, variants | PageHub and WhereItSits | `inspect/src/webview/PageHub.svelte`, `inspect/src/webview/WhereItSits.svelte`, `inspect/src/webview/page-hub.ts` | missing |
| Delete / rename page | page row menu | `inspect/src/webview/PagesList.svelte`, `inspect/src/webview/page-menu.ts` | missing |
| Manage external pages / offers | external pages list and offers | `inspect/src/webview/external-pages.ts`, `inspect/src/webview/AddWebPage.svelte` | missing |
| Page variants: save, switch, apply, share, discard | PageVariantSave/Dialogs/Switch | `inspect/src/webview/PageVariantSave.svelte`, `inspect/src/webview/PageVariantDialogs.svelte`, `inspect/src/webview/PageVariantSwitch.svelte` | missing |
| Markdown / document pages: view and edit | document tab | `inspect/src/webview/DocumentTab.svelte` | missing |

## Components

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the Components list tree (folders, uses count) | ComponentsList tab | `inspect/src/webview/ComponentsList.svelte`, `inspect/src/webview/components.ts`, `inspect/src/webview/components-tree.ts` | partial |
| Select a component to preview/inspect | click component row | `inspect/src/webview/ComponentsList.svelte`, `inspect/src/webview/ComponentArea.svelte` | missing |
| Edit component props/params and apply to page | ComponentProps and ComponentParams | `inspect/src/webview/ComponentProps.svelte`, `inspect/src/webview/ComponentParams.svelte`, `inspect/src/webview/component-props.ts` | missing |
| Browse components gallery/variant carousel | ComponentsGallery | `inspect/src/webview/ComponentsGallery.svelte` | missing |
| Edit component on components canvas | ComponentsCanvas | `inspect/src/webview/ComponentsCanvas.svelte` | missing |
| Pick a component (search) to insert | ComponentPicker | `inspect/src/webview/ComponentPicker.svelte`, `inspect/src/webview/component-picker.ts` | missing |
| Insert component instance into selection or board | ComponentItemBar and component insert | `inspect/src/webview/ComponentItemBar.svelte`, `inspect/src/webview/ComponentPicker.svelte` | missing |
| Detach component / compare with another version | ComponentArea, compare component | `inspect/src/webview/ComponentArea.svelte`, `inspect/src/webview/compare-component.ts` | missing |
| Browse library: search, kind/collection/plan filters, preview, viewport, full screen | LibraryDialog | `inspect/src/webview/LibraryDialog.svelte`, `inspect/src/webview/library.ts`, `inspect/src/webview/LibraryThumb.svelte` | partial |
| Insert a library item | LibraryDialog Insert | `inspect/src/webview/LibraryDialog.svelte`, `inspect/src/webview/library-target.ts` | missing |

## Add

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the insert/add menu from the dock plus | dock + opens insert menu | `inspect/src/webview/structure-menu.ts`, `inspect/src/webview/add-menu.ts`, `inspect/src/webview/App.svelte` | missing |
| Insert text, heading, button, link, image, container | insert menu items | `inspect/src/webview/add-menu.ts`, `inspect/src/webview/structure-menu.ts` | missing |
| Add plugin items (graphics, icons & logos, gradient presets) | more menu contributed sections | `inspect/src/webview/add-menu.ts`, `inspect/src/webview/plugin-menus.ts` | missing |
| Add a web page from URL | AddWebPage | `inspect/src/webview/AddWebPage.svelte` | missing |
| Add an image (upload or URL), choose alt text | FillList / MediaPopover | `inspect/src/webview/FillList.svelte`, `inspect/src/webview/MediaPopover.svelte` | missing |
| Drop files / paste images / insert at drop target | file pick, insert-drop, image file | `inspect/src/webview/insert-drop.ts`, `inspect/src/webview/file-pick.ts`, `inspect/src/webview/image-file.svelte.ts` | missing |
| Add element/component directly to a board | AddToBoard | `inspect/src/webview/AddToBoard.svelte`, `inspect/src/webview/BoardComponent.svelte` | missing |

## Views

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See live device frames side by side on the stage | one frame per device with labels | `inspect/src/webview/DeviceBar.svelte`, `inspect/src/webview/CanvasShell.svelte`, `inspect/src/webview/device-stage.ts` | partial |
| Choose device preset (Full, Desktop, XL, Laptop, Tablet, Phone, iPhone, Pixel, iPad) and custom width | Device menu | `inspect/src/webview/DeviceBar.svelte`, `inspect/src/webview/sizes.ts` | missing |
| Rotate device / phone frame with bezel and notch | rotate button and device frames | `inspect/src/webview/DeviceBar.svelte`, `inspect/src/webview/DeviceChrome.svelte`, `inspect/src/webview/sizes.ts` | missing |
| Add / remove / arrange device frames | stage frame controls | `inspect/src/webview/PagesCanvas.svelte`, `inspect/src/webview/canvas-live.ts` | missing |
| Open views/places as tabs (page, Flows canvas, Components canvas, Focus) | View tabs and shell tabs | `inspect/src/webview/views.ts`, `inspect/src/webview/App.svelte`, `inspect/src/webview/WorkTabs.svelte` | missing |
| Split views side by side / stacked; drag across zones; resize split; close/focus | ViewArea | `inspect/src/webview/ViewArea.svelte`, `inspect/src/webview/view-actions.svelte.ts`, `inspect/src/view-places.ts` | missing |
| View settings, view lines, view menus | ViewSetting / ViewLine / view menu | `inspect/src/webview/ViewSetting.svelte`, `inspect/src/webview/ViewLine.svelte`, `inspect/src/webview/view-menu.ts`, `inspect/src/webview/view-context.ts` | missing |
| View tab host for data/dashboard views | ViewTabHost | `inspect/src/webview/ViewTabHost.svelte` | missing |
| Flow places and camera per place | place cameras for pages/boards/views | `inspect/src/webview/place-cameras.ts`, `inspect/src/webview/camera-policy.svelte.ts` | missing |

## Flows

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the Flows place and see recorded flows / empty state | Flows tab and bar | `inspect/src/webview/FlowsTab.svelte`, `inspect/src/webview/FlowsBar.svelte`, `inspect/src/webview/FlowsEmpty.svelte` | missing |
| Record a flow: name, save, discard, device switch | Record a flow bar | `inspect/src/webview/RecordingBar.svelte`, `inspect/src/webview/FlowsBar.svelte`, `inspect/src/webview/FlowsDeviceSwitch.svelte`, `inspect/src/host/flow-record.ts` | missing |
| Replay/play a flow, auto-replay after edits, retake a step picture | RecordedFlows, PlayView | `inspect/src/webview/RecordedFlows.svelte`, `inspect/src/webview/PlayView.svelte`, `inspect/src/webview/flow-replay.ts`, `inspect/src/webview/flow-auto-replay.ts` | missing |
| See flow map: states, pages, arrows, journeys, zoom and fit | FlowMap and Flow map tab | `inspect/src/webview/FlowMap.svelte`, `inspect/src/webview/FlowMapTab.svelte`, `inspect/src/webview/FlowJourneys.svelte`, `inspect/src/webview/FlowStates.svelte`, `inspect/src/webview/JourneysBar.svelte`, `inspect/src/webview/FlowArrows.svelte` | missing |
| Flow branches, gates, examples and status | flow branch/gates/examples | `inspect/src/webview/flow-branch.ts`, `inspect/src/webview/flow-gates.ts`, `inspect/src/webview/ExamplePicker.svelte`, `inspect/src/webview/ExampleField.svelte`, `inspect/src/webview/flow-status.ts` | missing |
| Find my flows / flows for AI agents | FlowsBar actions | `inspect/src/webview/FlowsBar.svelte`, `inspect/src/host/flows-host.ts` | missing |

## Boards

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the Boards place: grid, new board, empty state | Boards tab / bar / grid | `inspect/src/webview/BoardsGrid.svelte`, `inspect/src/webview/BoardsBar.svelte`, `inspect/src/webview/BoardsEmpty.svelte`, `inspect/src/webview/BoardsBeta.svelte` | missing |
| Create, name, duplicate, delete board | BoardsBar and board tools | `inspect/src/webview/BoardsBar.svelte`, `inspect/src/webview/boards-state.svelte.ts` | missing |
| Pan/zoom/fit board canvas and add frames | BoardCanvas and toolbar | `inspect/src/webview/BoardCanvas.svelte`, `inspect/src/webview/BoardTools.svelte`, `inspect/src/webview/board-view.svelte.ts` | missing |
| Add docs, text, images, links, components and frames | board item types and tools | `inspect/src/webview/BoardDoc.svelte`, `inspect/src/webview/BoardText.svelte`, `inspect/src/webview/BoardImage.svelte`, `inspect/src/webview/BoardLink.svelte`, `inspect/src/webview/BoardComponent.svelte`, `inspect/src/webview/BoardFrame.svelte`, `inspect/src/webview/board-kinds.ts` | missing |
| Edit board text/markdown | text edit in place | `inspect/src/webview/board-text-edit.ts`, `inspect/src/webview/BoardDoc.svelte` | missing |
| Arrange items: align, distribute, send to back/front, drag, grips, keys | BoardArrange and board drag/grips | `inspect/src/webview/BoardArrange.svelte`, `inspect/src/webview/board-drag.ts`, `inspect/src/webview/board-grips.ts`, `inspect/src/webview/board-keys.ts` | missing |
| Frame width/height, page/device, capture, save state, export PNG, open in tab | BoardCanvas frame controls and board shot | `inspect/src/webview/BoardFrame.svelte`, `inspect/src/webview/FrameSizeBox.svelte`, `inspect/src/webview/board-shot.ts`, `inspect/src/webview/board-frame.ts` | missing |
| Add current page/component/flow to a board | add-to-board flow | `inspect/src/webview/AddToBoard.svelte`, `inspect/src/webview/BoardComponent.svelte`, `inspect/src/webview/board-component.ts` | missing |

## Comments

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open comments face/list for a page | CommentsFace and CommentsList | `inspect/src/webview/CommentsFace.svelte`, `inspect/src/webview/CommentsList.svelte` | missing |
| Add a comment on a page/element, reply, resolve | comment composer and thread | `inspect/src/webview/CommentsList.svelte`, `inspect/src/webview/comments.ts` | missing |
| Write a round summary and publish a new review round | round summary field and publish button | `inspect/src/webview/CommentsList.svelte`, `inspect/src/webview/comments.ts` | missing |
| Send a comment to an agent or copy it for an agent | thread actions | `inspect/src/webview/CommentsList.svelte` | missing |
| Save a comment as a design rule | thread action | `inspect/src/webview/CommentsList.svelte`, `inspect/src/host/design-rule.ts` | missing |
| Comments on a shared snapshot (targets, resolved) | snapshot comments and target resolution | `inspect/src/webview/snapshot-comments.ts`, `inspect/src/webview/snapshot-target.ts` | missing |

## Checks

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open page checks menu and panel | Checks menu / panel | `inspect/src/webview/ChecksMenu.svelte`, `inspect/src/webview/ChecksPanel.svelte` | missing |
| See site checks and issues for pages/routes | SiteChecks and site checks state | `inspect/src/webview/SiteChecks.svelte`, `inspect/src/webview/site-checks.svelte.ts`, `inspect/src/webview/site-issues.ts` | missing |
| See check markers / problem badges on the page; toggle badges | CheckMarkers, ProblemBadges, BadgesToggle | `inspect/src/webview/CheckMarkers.svelte`, `inspect/src/webview/ProblemBadges.svelte`, `inspect/src/webview/BadgesToggle.svelte`, `inspect/src/webview/check-markers.ts` | missing |
| See element issues (source, problems) in the editor | ElementIssues | `inspect/src/webview/ElementIssues.svelte`, `inspect/src/webview/site-probe.ts` | missing |
| Fix an issue with Feego/agent | Fix action / site fix | `inspect/src/webview/ChecksPanel.svelte`, `inspect/src/webview/site-fix.ts`, `inspect/src/webview/site-driver.ts` | missing |
| Ignore a problem / button exception | problem actions and tracking | `inspect/src/webview/problem-actions.ts`, `inspect/src/webview/problem-tracking.svelte.ts`, `inspect/src/webview/problem-pins.ts` | missing |
| Run design audit / install Impeccable / review trajectory | design audit and drift findings | `inspect/src/webview/ChecksMenu.svelte`, `inspect/src/webview/design-drift.ts`, `inspect/src/host/design-audit` | missing |
| Persona reviews and findings list (filters, re-review, fix with agent) | FindingsList, PersonaAvatar, MoodSparks | `inspect/src/webview/FindingsList.svelte`, `inspect/src/webview/PersonaAvatar.svelte`, `inspect/src/webview/MoodSparks.svelte`, `inspect/src/webview/personas-view.svelte.ts` | missing |
| SEO page checks / edit page SEO | ChecksMenu SEO action and SeoPanel | `inspect/src/webview/ChecksMenu.svelte`, `packages/cms-ui/src/SeoPanel.svelte` | missing |
| Impact label, focus usage, copy checks | impact and focus usage overlays | `inspect/src/webview/ImpactLabel.svelte`, `inspect/src/webview/impact-view.ts`, `inspect/src/webview/focus-usage.ts`, `inspect/src/webview/copy-checks.ts` | missing |
| Switch frame height mode (full height, fixed, size) | page frame height options | `inspect/src/webview/PageMenu.svelte`, `inspect/src/webview/page-height-icons.ts`, `inspect/src/webview/page-height.ts` | partial |
| Tap-target warning and "Grow to 44px" | element sheet issue card | `inspect/src/webview/ElementIssues.svelte`, `inspect/src/webview/site-issues.ts` | partial |

## Changes

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the changes/history list and see edits | ChangesTab and ChangesList | `inspect/src/webview/ChangesTab.svelte`, `inspect/src/webview/ChangesList.svelte`, `inspect/src/webview/changes-log.ts` | missing |
| Open source / diff for a change; toggle visual vs source | change actions and source open | `inspect/src/webview/ChangesList.svelte`, `inspect/src/webview/DiffView.svelte`, `inspect/src/webview/change-actions.ts` | missing |
| Undo one edit / redo / undo all | undo and redo controls and shortcuts | `inspect/src/webview/ChangesList.svelte`, `inspect/src/webview/checkpoints.svelte.ts`, `inspect/src/host/edit-journal.ts` | missing |
| Compare before/after with slider; compare routes/variants | ChangesStage and CompareView | `inspect/src/webview/ChangesStage.svelte`, `inspect/src/webview/CompareView.svelte`, `inspect/src/webview/CompareButton.svelte`, `inspect/src/webview/changes-compare.ts` | missing |
| Revert an edit (revert dialog, revert through dependants) | RevertDialog and revert action | `inspect/src/webview/RevertDialog.svelte`, `inspect/src/webview/change-actions.ts`, `inspect/src/host/revert-plan.ts` | missing |
| Save/restore checkpoints | checkpoints | `inspect/src/webview/checkpoints.svelte.ts` | missing |
| Review proposals: accept, discard, open picture | ProposalsMenu and proposals state | `inspect/src/webview/ProposalsMenu.svelte`, `inspect/src/webview/view-proposals.ts` | missing |
| Swipes: review deck, swipe cards, feed, run/revert | Swipes screens and cards | `inspect/src/webview/SwipesFeed.svelte`, `inspect/src/webview/SwipesFace.svelte`, `inspect/src/webview/SwipeCard.svelte`, `inspect/src/webview/ReviewDeck.svelte`, `inspect/src/webview/swipe-state.svelte.ts`, `inspect/src/webview/swipes/swipe-deck.svelte.ts` | missing |
| Design swipes / design capture | DesignSwipe and design swipe state | `inspect/src/webview/DesignSwipe.svelte`, `inspect/src/webview/design-swipe.svelte.ts` | missing |
| Routines panel: list, run now, copy URL/secret/command | RoutinesPanel | `inspect/src/webview/RoutinesPanel.svelte`, `inspect/src/webview/routine-view.ts` | missing |
| Review pins/tracking: re-review, fix with agent, resolve | ReviewPins and review tracking | `inspect/src/webview/ReviewPins.svelte`, `inspect/src/webview/review-tracking.svelte.ts` | missing |
| Discard all changes / copy changes for agent | ChangesList actions | `inspect/src/webview/ChangesList.svelte` | missing |

## Git

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the current branch chip | branch chip next to project/chat header | `inspect/src/webview/FeegoBranches.svelte`, `inspect/src/webview/branch-state.svelte.ts` | done |
| Open branch menu: search, create/name branch, switch, checkout commit, recent commits | BranchMenu via BranchesButton | `inspect/src/webview/BranchMenu.svelte`, `inspect/src/webview/BranchesButton.svelte`, `inspect/src/webview/git-state.svelte.ts` | missing |
| Commit: message, git identity fields, commit only, open in source control | GitCommit | `inspect/src/webview/GitCommit.svelte`, `inspect/src/webview/git-view.ts` | missing |
| Push / pull / sync / update / PR notice | git actions and notices | `inspect/src/webview/SyncNotice.svelte`, `inspect/src/webview/PrNotice.svelte`, `inspect/src/webview/git-state.svelte.ts` | missing |
| Worktrees panel: list, switch, create agent task, compare/merge/discard/peek/scope | WorktreePanel and WorktreeSwitcher | `inspect/src/webview/WorktreePanel.svelte`, `inspect/src/webview/WorktreeSwitcher.svelte`, `inspect/src/webview/worktree-panel.svelte.ts`, `inspect/src/webview/worktree-switch.ts` | missing |
| Cloud save / save bar / steps for cloud work | CloudSave, CloudSaveBar, CloudSteps | `inspect/src/webview/CloudSave.svelte`, `inspect/src/webview/CloudSaveBar.svelte`, `inspect/src/webview/CloudSteps.svelte`, `inspect/src/webview/cloud-save.ts` | missing |
| Git refs cards: load ref, open on GitHub | RefCard and git refs | `inspect/src/webview/RefCard.svelte`, `inspect/src/webview/git-refs.svelte.ts`, `inspect/src/webview/git-view.ts` | missing |
| Connect/manage GitHub account (settings) | GitHub settings page / github view | `inspect/src/webview/github-view.ts`, `src/lib/components/settings/pages/GithubPage.svelte` | missing |
| Choose where edits go (current branch vs worktree) | Edit destination menu | `inspect/src/webview/EditDestinationMenu.svelte`, `inspect/src/webview/git-view.ts` | missing |

## Share

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the share menu from the top bar | ShareMenu/SharePopover | `inspect/src/webview/ShareMenu.svelte`, `inspect/src/webview/SharePopover.svelte` | missing |
| Start / stop live sharing; copy/open link; QR code; choose who can open, expiry, who is here, remove viewer | SharePanel and SharePopover | `inspect/src/webview/SharePanel.svelte`, `inspect/src/webview/SharePopover.svelte`, `inspect/src/webview/ShareQr.svelte`, `inspect/src/webview/share-view.ts` | missing |
| Make / revoke a client preview link; invite client by email/site | InviteClient and client preview | `inspect/src/webview/InviteClient.svelte`, `inspect/src/webview/SharePopover.svelte`, `inspect/src/webview/client-preview-view.ts` | missing |
| Handoff menu: set up, copy prompt, check, open Studio | HandoffMenu | `inspect/src/webview/HandoffMenu.svelte`, `inspect/src/webview/handoff-menu.ts`, `inspect/src/webview/handoff-prompt.ts` | missing |
| Visitor sign-in / account for shared pages | visitor account flow | `inspect/src/webview/visitor-account.ts`, `inspect/src/webview/share-view.ts` | missing |
| Public share page (s/id): snapshot, comments, aside, verdict | shared page routes | `src/routes/s/[id]/+page.svelte`, `src/routes/s/[id]/+page.server.ts`, `src/routes/s/[id]/snapshot/[...path]/+server.ts`, `src/routes/v/[token]/+server.ts` | missing |
| Links page listing shared links | web links page and component | `src/routes/app/links/+page.svelte`, `src/lib/components/app/Links.svelte` | missing |

## Publish

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open publish button/menu | PublishButton in top bar | `inspect/src/webview/PublishButton.svelte`, `inspect/src/webview/publish-button.ts` | missing |
| Publish the site / deploy | publish action / host deploy | `inspect/src/webview/PublishButton.svelte`, `inspect/src/host/deploy` | missing |
| See publish list: approve, reject, undo publish | PublishList | `inspect/src/webview/PublishList.svelte` | missing |
| Configure publishing rules and branch | PublishSettings | `inspect/src/webview/PublishSettings.svelte` | missing |
| Ask agent / copy for external agent on publish failure | PublishButton fallback actions | `inspect/src/webview/PublishButton.svelte` | missing |
| Publishing from web studio (site edit publish/schedules) | web studio publish endpoints | `src/routes/studio/[site]/+page.svelte`, `src/lib/studio/web-port.ts` | missing |

## Import

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Import from Figma: connect, paste link, read file/components/screens, choose and apply, pictures/tokens | FigmaImport, FigmaComponents, FigmaScreens, FigmaMade | `inspect/src/webview/FigmaImport.svelte`, `inspect/src/webview/FigmaComponents.svelte`, `inspect/src/webview/FigmaScreens.svelte`, `inspect/src/webview/FigmaMade.svelte`, `inspect/src/webview/figma-import-copy.ts` | missing |
| Import from Penpot: token, file link, boards, apply | PenpotImport | `inspect/src/webview/PenpotImport.svelte`, `inspect/src/host/penpot` | missing |
| Import a conversation: find sessions, paste conversation, import file, continue agent | ImportDialog and ImportButton | `inspect/src/webview/ImportDialog.svelte`, `inspect/src/webview/ImportButton.svelte`, `inspect/src/webview/import-state.svelte.ts` | missing |
| Review imported agent sessions: add all, ignore all, decide later, rescan | AgentImport screens | `inspect/src/webview/AgentImportAsk.svelte`, `inspect/src/webview/AgentImportList.svelte`, `inspect/src/webview/AgentImportReview.svelte`, `inspect/src/webview/agent-import.svelte.ts` | missing |
| Paste text/image into the composer | PastedDialog and pasted composer | `inspect/src/webview/PastedDialog.svelte`, `inspect/src/webview/pasted-composer.svelte.ts` | missing |
| Designs: files, design panel/editor, samples, logos, link cards, drift list | DesignsTab and design components | `inspect/src/webview/DesignsTab.svelte`, `inspect/src/webview/DesignPanel.svelte`, `inspect/src/webview/DesignEditor.svelte`, `inspect/src/webview/DesignSample.svelte`, `inspect/src/webview/DesignLogos.svelte`, `inspect/src/webview/DesignLinkCard.svelte`, `inspect/src/webview/DriftList.svelte` | missing |
| Token editor/import, roles list, typography preview | token and preview panels | `inspect/src/webview/TokenEditor.svelte`, `inspect/src/webview/TokenImport.svelte`, `inspect/src/webview/RolesList.svelte`, `inspect/src/webview/TypographyPreview.svelte` | missing |
| Bring in from other design sources (Figma/Penpot pills in chat) | Figma/Penpot entry pills | `inspect/src/webview/FigmaImport.svelte`, `inspect/src/webview/PenpotImport.svelte`, `inspect/src/webview/import-sources.ts` | missing |

## Data

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the Data place/bar/panel/home | DataBar, DataPanel, DataHome | `inspect/src/webview/DataBar.svelte`, `inspect/src/webview/DataPanel.svelte`, `inspect/src/webview/DataHome.svelte` | missing |
| Browse tables/views, search, sort, refresh, load more, see read-only state | DataPanel filters/actions | `inspect/src/webview/DataPanel.svelte`, `inspect/src/webview/data-view.ts`, `inspect/src/webview/data-views.ts` | missing |
| Show a data view on the page; edit data mode | Show on page and data mode | `inspect/src/webview/DataPanel.svelte`, `inspect/src/webview/data-mode.ts`, `inspect/src/webview/data-edit.ts` | missing |
| Write/edit a row: field edits, insert/delete, confirm, row sheet previous/next | RowSheet and row editing | `inspect/src/webview/RowSheet.svelte`, `inspect/src/webview/row-fields.ts`, `inspect/src/webview/row-search.ts`, `inspect/src/webview/display-cell.ts` | missing |
| Dashboards: list, view, refresh, drag width, charts, controls, date range, compare | DashboardView, DashChart, DashControls | `inspect/src/webview/DashboardView.svelte`, `inspect/src/webview/DashChart.svelte`, `inspect/src/webview/DashControls.svelte`, `inspect/src/webview/dashboard-charts.ts`, `inspect/src/webview/dashboard-controls-view.ts` | missing |
| Dashboard actions: preview, run, approve functions, auto-update, share link/stop sharing | ActionPill, ActionDialog, ActionBanner, dashboard actions | `inspect/src/webview/ActionPill.svelte`, `inspect/src/webview/ActionDialog.svelte`, `inspect/src/webview/ActionBanner.svelte`, `inspect/src/webview/dashboard-actions.ts` | missing |
| Data collections / collections view / data cursors | CollectionsBar and collections view | `inspect/src/webview/CollectionsBar.svelte`, `packages/cms-ui/src/collections/CollectionsView.svelte`, `inspect/src/webview/DataCursors.svelte` | missing |
| View versions/history: refresh, undo, revert, remove | ViewTabHost and view actions | `inspect/src/webview/ViewTabHost.svelte`, `inspect/src/webview/view-actions.svelte.ts` | missing |
| Ask agent / read docs when data is empty | DataEmpty actions | `inspect/src/webview/DataEmpty.svelte`, `inspect/src/webview/data-agent-prompt.ts` | missing |

## CMS

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open the content editor / content app and edit site content | ContentApp, ContentEditor, ContentPanel, ContentSide | `inspect/src/webview/ContentApp.svelte`, `inspect/src/webview/ContentEditor.svelte`, `inspect/src/webview/ContentPanel.svelte`, `inspect/src/webview/ContentSide.svelte` | missing |
| Edit content fields online (text, images, links) with saved state | ContentField, ContentOverlay | `inspect/src/webview/ContentField.svelte`, `inspect/src/webview/ContentOverlay.svelte`, `inspect/src/webview/content-chrome.ts` | missing |
| Add/remove/reorder content blocks | BlockMenu and content outline | `inspect/src/webview/BlockMenu.svelte`, `inspect/src/webview/content-outline.ts` | missing |
| Collections: switch pages/collections/data, browse entries, edit entry fields | CollectionsBar and CMS collections | `inspect/src/webview/CollectionsBar.svelte`, `packages/cms-ui/src/collections/CollectionsView.svelte`, `inspect/src/webview/entries-port.ts` | missing |
| See changes/history; undo staged changes; "Written" view | ChangedList, HistoryPanel, content changes | `inspect/src/webview/ChangedList.svelte`, `inspect/src/webview/HistoryPanel.svelte`, `inspect/src/webview/content-changes.ts`, `inspect/src/webview/content-pages.ts` | missing |
| Draft/submit/approve/reject content changes; schedule publish | content workflow and ScheduleBox | `inspect/src/webview/ContentPanel.svelte`, `inspect/src/webview/ScheduleBox.svelte`, `inspect/src/host/content` | missing |
| SEO panel: title/description, preview, social image upload | SeoPanel | `packages/cms-ui/src/SeoPanel.svelte`, `inspect/src/webview/content-view.ts` | missing |
| Translations panel: languages, search, write, missing badges, locale switch | TranslationsPanel and LocaleSwitch | `inspect/src/webview/TranslationsPanel.svelte`, `packages/cms-ui/src/LocaleSwitch.svelte`, `inspect/src/webview/translations-view.ts` | missing |
| Media popover: web address, upload, alt text | MediaPopover | `inspect/src/webview/MediaPopover.svelte` | missing |
| Page trail / byline / page hub inside CMS | page hub and trail | `inspect/src/webview/PageHub.svelte`, `inspect/src/webview/Byline.svelte`, `inspect/src/webview/page-trail.ts` | missing |
| Studio site editor (web studio picker and per-site screen) | web studio screens | `src/routes/studio/+page.svelte`, `src/routes/studio/[site]/+page.svelte`, `packages/cms-ui/src/Studio.svelte`, `packages/cms-ui/src/StudioBar.svelte` | missing |
| Template input and page form in CMS | TemplateInput and PageForm | `packages/cms-ui/src/TemplateInput.svelte`, `inspect/src/webview/PageForm.svelte` | missing |

## Settings

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Open settings from the logo menu or ⌘, | LogoMenu → settings; desktop menu Settings… | `inspect/src/webview/LogoMenu.svelte`, `inspect/src/webview/FeegaSettings.svelte`, `desktop/src/main/menu.ts` | partial |
| Toggle a boolean setting (generic setting row) | settings menu groups hold switch rows | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/webview/settings-state.svelte.ts`, `inspect/src/settings.ts` | partial |
| Pick a choice setting from a submenu | choice row opens options list | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/webview/settings-state.svelte.ts` | partial |
| Edit a text setting (dev command, relay URL) and submit | text row opens editing field | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/settings.ts` | partial |
| Read version / framework / styling facts | settings header facts | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/settings.ts` | partial |
| Dev server popover: framework, command, port, copy URL, open in browser | ServerPopover | `inspect/src/webview/ServerPopover.svelte`, `inspect/src/host/server-info.ts` | missing |
| Agent settings: edit/add/remove agent definitions, tools, memory, chat detail | AgentSettings + agent defs/tools | `inspect/src/webview/AgentSettings.svelte`, `inspect/src/webview/AgentTools.svelte`, `inspect/src/webview/AgentMemory.svelte`, `inspect/src/webview/agent-configs.ts` | missing |
| Settings backups: list and restore | FeegaSettings backup list | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/host/settings-safe/settings-backup.ts` | missing |
| Notifications settings (toggles, notify phone, daily report) | settings groups / notification rows | `inspect/src/webview/FeegaSettings.svelte`, `inspect/src/settings.ts` | partial |
| View and window settings (layout, edit destination, chat detail, motion, Figma/Penpot flags) | ViewSetting and view actions | `inspect/src/webview/ViewSetting.svelte`, `inspect/src/webview/view-actions.svelte.ts`, `inspect/src/webview/ViewLine.svelte` | partial |
| Agent memory & tools settings reachable from settings/menu | Agent settings subpanels | `inspect/src/webview/FeegaMenu.svelte`, `inspect/src/webview/AgentMemory.svelte`, `inspect/src/webview/AgentTools.svelte` | missing |

## Account

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Sign in through the system browser (providers, loopback/custom scheme, safeStorage) | sign-in dialog/menu opens browser, waits for callback | `inspect/src/webview/SignInDialog.svelte`, `inspect/src/webview/SignInMenu.svelte`, `inspect/src/host/chrome-session/sign-in.ts`, `desktop/src/main/account.ts` | missing |
| See signed-in email/role and account menu page | account menu shows email, role, sign in/out | `inspect/src/webview/FeegaMenu.svelte`, `inspect/src/webview/LogoMenu.svelte` | partial |
| Sign out | account menu Sign out | `inspect/src/webview/FeegaMenu.svelte`, `desktop/src/main/account.ts` | partial |
| Team: switch team, manage team, members, invites, roles, plan banner | team screens and API | `inspect/src/webview/FeegaMenu.svelte`, `desktop/src/main/team-api.ts`, `src/lib/components/team/TeamPage.svelte`, `src/routes/app/team/+page.svelte` | missing |
| Billing: plan, checkout, portal, invoices; credits top-up | web billing and credits pages plus desktop links | `src/lib/components/settings/pages/BillingPage.svelte`, `src/lib/components/settings/pages/CreditsPage.svelte`, `desktop/src/main/links.ts` | missing |
| Profile settings: names, organization, avatar, delete account | web profile settings page | `src/lib/components/settings/pages/ProfilePage.svelte`, `src/routes/app/settings/profile/+page.svelte` | missing |
| GitHub account connect/logout | GitHub settings page and desktop view | `src/lib/components/settings/pages/GithubPage.svelte`, `inspect/src/webview/github-view.ts` | missing |
| Notification channels (push, Telegram) | notification and Telegram panels | `src/lib/components/settings/NotificationsPanel.svelte`, `src/lib/components/settings/TelegramPanel.svelte` | missing |
| Settings overview page | web settings shell and tabs | `src/routes/app/settings/+layout.svelte`, `src/lib/components/settings/SettingsTabs.svelte`, `src/routes/app/settings/+page.svelte` | missing |
| Hosts/machines, paired devices, phone pairing/QR/remove, browser pairing | machines page and PhoneDialog/PhoneDevices | `src/routes/app/hosts/+page.svelte`, `src/lib/components/app/Machines.svelte`, `inspect/src/webview/PhoneDialog.svelte`, `inspect/src/webview/PhoneDevices.svelte` | missing |
| Studios, links pages and cloud project env/sandbox controls | web studios/links/env/sandbox screens | `src/routes/app/studios/+page.svelte`, `src/routes/app/links/+page.svelte`, `src/routes/app/env/[project]/+page.svelte`, `src/routes/app/sandbox/[project]/+page.svelte` | missing |
| Support / star prompt actions (star, follow, Discord, coffee, share) | SupportList and StarPrompt; menu support rows | `inspect/src/webview/SupportList.svelte`, `inspect/src/webview/StarPrompt.svelte` | partial |
| Carry work to Cloud / other computers (consent, answer, bring, keep, dismiss) | CarryNotice and home carry flow | `inspect/src/webview/CarryNotice.svelte`, `inspect/src/host/carry-session.ts`, `inspect/src/cloud-work.ts` | missing |
| Web auth pages: login, reset password, OAuth callback, onboarding, CLI device/callback, OAuth consent, export | web auth routes | `src/routes/login/+page.svelte`, `src/routes/auth/reset-password/+page.svelte`, `src/routes/auth/callback/+server.ts`, `src/routes/cli/device/+page.svelte`, `src/routes/cli/callback/+page.svelte`, `src/routes/oauth/authorize/+page.svelte`, `src/routes/account/export/+server.ts` | missing |

## Home

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| See the home screen (stage, Feego, open/new buttons) | HomeStart when no project is open | `inspect/src/webview/home/HomeStart.svelte`, `inspect/src/webview/home/home.svelte.ts` | partial |
| See the project list (open, recent, status, search, switch) | HomeList and project dropdown | `inspect/src/webview/home/HomeList.svelte`, `inspect/src/webview/home/home-bridge.ts`, `inspect/src/webview/home/home.svelte.ts` | partial |
| Your projects dropdown: current project, open folder, cloud projects, new project, clone repository | home project dropdown actions | `inspect/src/webview/home/HomeList.svelte`, `inspect/src/webview/home/home-bridge.ts`, `desktop/src/main/desk.ts` | partial |
| New project: describe what to make, choose stack/template/agent, scaffold, install, open | NewProject and product stage | `inspect/src/webview/home/NewProject.svelte`, `inspect/src/webview/home/new-project.svelte.ts`, `inspect/src/webview/home/product/ProductStage.svelte`, `desktop/src/main/project-creator.ts` | partial |
| Open a folder / pick folder | host folder picker | `inspect/src/webview/home/HomeStart.svelte`, `desktop/src/main/main.ts`, `desktop/src/main/open-plan.ts` | missing |
| Clone a repository / bring in a folder | clone/plan and bring dialog | `desktop/src/main/clone.ts`, `inspect/src/webview/home/BringDialog.svelte`, `desktop/src/main/deep-link.ts` | missing |
| Onboarding / welcome: goals, wish, "Shall I set it up?", origins | Onboarding and WelcomeCard/Choices/Origins | `inspect/src/webview/Onboarding.svelte`, `inspect/src/webview/WelcomeCard.svelte`, `inspect/src/webview/WelcomeChoices.svelte`, `inspect/src/webview/WelcomeOrigins.svelte` | partial |
| First run: new app vs work on project, describe app, choose how to decide, findings | FirstRunFace and first-run state | `inspect/src/webview/FirstRunFace.svelte`, `inspect/src/webview/first-run.svelte.ts` | partial |
| Profile questions: role, work setting, team size, how found | ProfileAsk and ProfileQuestions | `inspect/src/webview/ProfileAsk.svelte`, `inspect/src/webview/ProfileQuestions.svelte` | partial |
| Support list on first run (star, share, coffee, etc.) | SupportList | `inspect/src/webview/SupportList.svelte`, `inspect/src/webview/onboarding-slides.ts` | partial |
| Notices: update available, what's new, email signup | Notices stack | `inspect/src/webview/Notices.svelte`, `inspect/src/webview/NoticeLine.svelte` | partial |
| Project menu on home (open, recent, new, close, show folder) | project menu dropdown | `inspect/src/webview/ProjectMenu.svelte`, `inspect/src/webview/project-menu.ts`, `inspect/src/webview/ProjectDropdown.svelte` | partial |
| Home asks / agent logos / stage wait | HomeAsks, AgentLogo, StageWait | `inspect/src/webview/home/HomeAsks.svelte`, `inspect/src/webview/home/AgentLogo.svelte`, `inspect/src/webview/home/StageWait.svelte` | missing |
| Workspace notices: still there, session ended, cut off, lost edits, switch veil | remaining home face components | `inspect/src/webview/StillThere.svelte`, `inspect/src/webview/SessionEnded.svelte`, `inspect/src/webview/CutOff.svelte`, `inspect/src/webview/LostEdits.svelte`, `inspect/src/webview/SwitchVeil.svelte` | missing |
| Web home/projects/new routes adapted to desktop home | web dashboard home | `src/routes/app/+page.svelte`, `src/routes/app/new/+page.svelte`, `src/lib/server/dashboard/projects-home.ts` | missing |

## Shortcuts

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Send chat message with Enter | Enter in composer | `inspect/src/webview/AiPanel.svelte` | done |
| Clear selection with Escape | Escape | `inspect/src/webview/selection.ts`, `inspect/src/webview/escape-layer.ts` | done |
| Zoom with ⌘/Ctrl +, −, 0 | keyboard zoom | `inspect/src/webview/canvas-view.ts`, `inspect/src/webview/zoom-hold.ts` | done |
| Undo / redo with ⌘Z / ⇧⌘Z | editor undo/redo | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/editor-mode.ts` | missing |
| Ask Feego with ⌘K | quick ask shortcut | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/QuickAsk.svelte` | missing |
| Back / forward with ⌘[ / ⌘] | tab navigation shortcuts | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/WorkTabs.svelte` | missing |
| Reload with ⌘R | reload shortcut | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/App.svelte` | missing |
| Switch mode with P / D / N (preview, design, navigate) | editor mode keys | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/editor-mode.ts` | missing |
| Switch device with 1 / 2 / 3 / 4 (full, desktop, tablet, phone) | device keys | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/sizes.ts` | missing |
| Toggle controls with ⌘\ and layers with ⇧⌘\ | side/layers shortcuts | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/App.svelte` | missing |
| Toggle badges with ⇧I | badges shortcut | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/BadgesToggle.svelte` | missing |
| Open Swipes with ⌥S and Compare with ⌥C | swipes/compare shortcuts | `inspect/src/webview/shortcuts-list.ts`, `inspect/src/webview/SwipesFeed.svelte`, `inspect/src/webview/CompareView.svelte` | missing |
| Close/reopen tab with ⌘W / ⇧⌘T | tab shortcuts | `inspect/src/webview/LogoMenu.svelte`, `inspect/src/webview/WorkTabs.svelte` | missing |
| Switch project ⇧⌘O, hide rail ⌘., settings ⌘, | logo shortcuts | `inspect/src/webview/LogoMenu.svelte`, `desktop/src/main/menu.ts` | missing |
| Open the shortcuts list page (8 logo shortcuts) | Logo menu → shortcuts | `inspect/src/webview/LogoMenu.svelte`, `inspect/src/webview/shortcuts-list.ts` | partial |
| Escape / key handling in menus and dialogs | escape layer | `inspect/src/webview/escape-layer.ts` | missing |

## Desktop-only host features

| What a user can do | How in the real app | Source | State |
|---|---|---|---|
| Native Electron shell that hosts the Blood UI and the engine | BrowserWindow, WebContentsView, single instance, app menu | `desktop/src/main/main.ts`, `desktop/src/main/tabs.ts` | missing |
| Open a folder through the system folder picker | PickFolder / OpenFolder dialog | `desktop/src/main/main.ts`, `desktop/src/main/open-plan.ts` | missing |
| Drop one or more folders onto the window to open them | FoldersDropped handler | `desktop/src/main/folder-drop.ts`, `desktop/src/main/main.ts` | missing |
| Open a folder from argv / launch at cwd / first launch | launchPlan and launch candidates | `desktop/src/main/first-launch.ts`, `desktop/src/main/open-plan.ts` | missing |
| Create a new project: name, stack, template, scaffold, install deps, open | projectCreator and scaffold | `desktop/src/main/project-creator.ts`, `desktop/src/main/main.ts`, `cli/lib/scaffold/scaffold.ts` | missing |
| Clone a cloud project from account | CloneProject handler and account projects | `desktop/src/main/account-projects.ts`, `desktop/src/main/main.ts` | missing |
| Tabs per folder: open, switch, close, retry, restore last session | tabHost and last session | `desktop/src/main/tabs.ts`, `desktop/src/main/last-session.ts` | missing |
| Run the bundled `npx feega` launcher per tab | cli-process / cli-electron / cli-env | `desktop/src/main/cli-process.ts`, `desktop/src/main/cli-electron.ts`, `desktop/src/main/cli-env.ts` | missing |
| Start the user's app: detect framework/command/port, run dev server | dev-server and run plan | `inspect/src/host/dev-server.ts`, `inspect/src/host/dev-proxy.ts` | missing |
| Auto-install dependencies, trust/consent, keep server alive, stop server | dev server install policy and server stop | `inspect/src/host/dev-server.ts`, `inspect/src/host/install-policy.ts`, `inspect/src/host/server-stop.ts` | missing |
| Show dev server logs, errors, failure report, diagnosis, retry | dev log/output/report/diagnosis | `inspect/src/host/dev-log.ts`, `inspect/src/host/dev-output.ts`, `inspect/src/host/install-report.ts`, `inspect/src/host/diagnosis.ts` | missing |
| Preview the user's app through the dev proxy (origins, cookies, injected bridge, page guard) | dev proxy and preview headers | `inspect/src/host/dev-proxy.ts`, `inspect/src/host/preview-headers.ts`, `desktop/src/main/page-guard.ts` | missing |
| Static fallback server before dev server is up | static-dev | `inspect/src/host/static-dev.ts` | missing |
| Native application menu: Settings…, Wake settings…, Check for Updates…, Feega Cloud toggle, About/Hide/Quit, Edit cut/copy/paste/delete/select all, Window, Diagnostics trace | Electron Menu | `desktop/src/main/menu.ts`, `desktop/src/main/main.ts` | missing |
| Tray menu: running agent, ready proposals (Open/Discard), pause 1h/until tomorrow/resume, Wake settings, Quit | wakeTray and tray model | `desktop/src/main/tray.ts`, `desktop/src/main/tray-model.ts`, `desktop/src/main/main.ts` | missing |
| Dock badge for waiting approvals / daily report | dockBadge | `desktop/src/main/dock-badge.ts`, `desktop/src/main/main.ts` | missing |
| System notifications: agent alerts, permission alerts, proposal alerts, daily report | Notification and alert hosts | `desktop/src/main/alerts.ts`, `desktop/src/main/proposal-alerts.ts`, `desktop/src/main/main.ts` | missing |
| Updates: background check every 6h, download/verify, install on quit/now, available notice, manual check | update controller and menu | `desktop/src/main/updates/controller.ts`, `desktop/src/main/menu.ts`, `desktop/src/main/types.ts` | missing |
| Deep links feega://signin and feega://open?repo=…&branch=…; single-instance forwarding | deep link handlers | `desktop/src/main/deep-link.ts`, `desktop/src/main/main.ts` | missing |
| Sign-in session storage with safeStorage; sign out; account API | account store/session and browser sign-in | `desktop/src/main/account.ts`, `desktop/src/main/account-session.ts`, `inspect/src/host/chrome-session/sign-in.ts` | missing |
| Teams/account projects API and team switching in desktop | team API and host | `desktop/src/main/team-api.ts`, `desktop/src/main/main.ts`, `inspect/src/host/teams-host.ts` | missing |
| Wake settings / phone reachability / pairing relay | wake tray, wake window, phone host | `desktop/src/main/wake-window.ts`, `desktop/src/main/wake-data.ts`, `inspect/src/host/phone/phone-server.ts` | missing |
| Share over P2P/relay from the packaged desktop app | share host and packaged datachannel | `inspect/src/host/share/share-host.ts`, `desktop/scripts/after-pack.cjs`, `desktop/README.md` | missing |
| Page screenshot, capture snap, save PNG, reveal saved file | page-shot and save-png IPC | `desktop/src/main/page-shot.ts`, `desktop/src/main/save-png.ts`, `desktop/src/main/main.ts` | missing |
| Open external URLs in the system browser (allowlist) and copy to clipboard | shell open and clipboard IPC | `desktop/src/main/shell-links.ts`, `desktop/src/main/main.ts` | missing |
| Full-screen sync, immersive mode, native chat chrome/layout | full-screen sync and platform rows | `desktop/src/main/full-screen-sync.ts`, `desktop/src/main/platform.ts`, `desktop/src/main/tabs.ts` | missing |
| Login-shell PATH, Node runtime check, command execution | login path and node check | `desktop/src/main/login-path.ts`, `desktop/src/main/node-check.ts` | missing |
| First project / reopen last session / workspace memory / desk state | first project, last session, desk, store | `desktop/src/main/first-project.ts`, `desktop/src/main/last-session.ts`, `desktop/src/main/desk.ts`, `desktop/src/main/store.ts` | missing |
| Project arrival, local repo detection, project icon and info | arrival, local repo, project info | `desktop/src/main/arrival.ts`, `desktop/src/main/local-repo.ts`, `desktop/src/main/project-info.ts`, `desktop/src/main/project-icon.ts` | missing |
| Keep computer awake while agents work | awake blocker | `desktop/src/main/awake-blocker.ts`, `inspect/src/host/awake` | missing |
| Watch the editor for crashes / faults, retry, click-watch | editor watch/faults/retries/click-watch | `desktop/src/main/editor-watch.ts`, `desktop/src/main/editor-faults.ts`, `desktop/src/main/retries.ts`, `desktop/src/main/click-watch.ts` | missing |
| Telemetry/trace diagnostics and debug settings | diagnostics and trace log | `desktop/src/main/diagnostics.ts`, `desktop/src/main/trace-log.ts` | missing |
| Dark native theme and app fonts/media/chrome | nativeTheme and app assets | `desktop/src/main/main.ts`, `desktop/src/renderer/fonts.css` | missing |

## Counts

| State | Rows |
|---|---:|
| done | 35 |
| partial | 49 |
| missing | 281 |
| total | 365 |
