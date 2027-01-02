# Mobile chat parity

What the phone app needs so its chat does everything the desktop chat does.

Read from `origin/dev` at `8f307d890` (desktop chat, host) and `origin/mobile-finish` at `e40a4e97c` (app, `docs/mobile/SPEC.md`, `STATUS.md`). Nothing was run: the desktop side is read from code, the app side is read from code and from `STATUS.md`. Where a claim is a guess it says so.

Paths: `wv/` is `inspect/src/webview/`, `host/` is `inspect/src/host/`, `msg` is `inspect/src/messages.ts`, `m/` is `mobile/src/` on `mobile-finish`.

Count: 116 abilities in section 1. 17 work, 24 work partly, 75 are missing.

## 0. How the phone talks to the host

These facts decide most of the rows below.

1. **LAN pairing.** `host/phone/phone-server.ts` opens a listener that serves only `POST /pair` and the socket `/phone`. The socket is handed to `adopt(socket, undefined)` in `host/editor-server.ts`. With no context header `standingOf` answers `Standing.Host` (`host/share/visitor-registry.ts`), so the phone is a full host: every `ToHost` message is accepted and every `ToView` message is broadcast to it, unfiltered. Chat works today. The cost is that a paired phone can also do git push, deploy and delete.
2. **Relay (Remote and Cloud).** The phone joins as a visitor. `host/share/gate.ts` drops every `ToHost` kind that has no row in `RULES`, and none of `ai-*`, `proposal-*`, `agent-run-*`, `import-*`, `tree-*`, `dictate-*`, `memory-*`, `viewing` has one. `host/share/view-filter.ts` sets every chat message to `Show.Nobody` (`ai-agents`, `ai-state`, `ai-event`, `ai-queue`, `ai-chats`, `ai-chat`, `ai-image-data`, `agent-runs`, `subagents`, `trees`, `memory`, `agent-tools`, `file-refs`, `artifact-data`, `dictation`, `talk`) and `proposals` to editors only. **Done (X1):** the host has a visitor kind for the owner's own device, verified by the host itself (`PAIRING.md`, last section). Guests, teammates, editors and org admins are unchanged.
3. **Broadcast.** `ai-chat` (the reply to `ai-open`) is sent to every socket. The desktop handler `aiHeard` in `wv/ai-state.svelte.ts` falls back to `snapshotInto(ai, message)` when no panel claimed the request. A phone that opens a chat today therefore swaps the chat shown in the desktop panel. `m/transport/host.ts` sends `ai-open` without a `request` id. Section 2, X2.
4. **Size.** The relay caps a message at 1 MiB (`packages/share-protocol/src/limits.ts`, `MAX_MESSAGE_BYTES`). The desktop allows 5 MB images and 20 MB files, sent as base64 inside `ai-send`. Fine on LAN, impossible on the relay. Section 2, X5.
5. **What the app speaks today** (`m/transport/host.ts`): out `ai-list`, `ai-open`, `ai-send`, `ai-answer`, `ai-cancel`, `ai-queue-remove`, `proposals-list`, `proposal-accept`, `proposal-discard`; in `ai-chats`, `ai-chat`, `ai-event` (kinds `text`, `tool`, `permission`, `notice`, `done`, `failed`), `ai-state`, `ai-queue`, `proposals`. Items of kind `thought`, `plan`, `peer` are dropped by the `ITEM` table. Nothing else is read or sent.
6. **Two mistakes in the app that look like parity gaps.** `m/ui/ChatList.tsx` hard-codes `NOW = Date.UTC(2026, 11, 20, 10)`, so every age is wrong. `m/transport/host.ts` maps `ChatRow.slug` to `project`, but `slug` is the team agent (Designer, Developer), not a project (`wv/chat-list.ts`, `wv/AgentRail.svelte`). Redo is not "missing from the protocol": `wv/run-verdict.ts` sends it as `ai-send` to the chat with the text `Make another version of "<line>".`, and `m/transport/host.ts` throws `REDO_UNSUPPORTED` instead of doing the same.

## 1. Abilities

State is `Works`, `Partly` or `Missing`. "Host" lists the messages the desktop uses; `->` is host to view. "Phone" says how it should look when the desktop form does not fit.

Phone conventions used below, so rows stay short:

| Desktop form | Phone form |
|---|---|
| Hover, tooltip | Visible label, or long-press for the explanation |
| Right-click menu (agent rail: New chat, Edit agent) | Long-press, action sheet |
| Popover (plus menu, model chip, agent menu, usage) | Bottom sheet, one level per screen, back arrow |
| Drag (window move, resize, dock, snap) | None. One chat per screen, stack navigation |
| Row hover buttons (rename, delete) | Swipe row, or long-press |
| Keyboard shortcuts | A button each. Hardware keyboard on iPad may add the shortcut |
| Side card (history, settings) | Full screen, or sheet |

### 1.1 Composer

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| C1 | Multi-line box, grows to 160 px, placeholder names the agent | `AiPanel.svelte` textarea, `placeholderOf` in `ai-view.ts` | none | Works | Same. Placeholder still says "Message the agent": use the agent name |
| C2 | Enter sends, Shift+Enter newline, never while an IME is composing | `ai-keys.ts` | none | Partly | App: Return sends and there is no newline (`submitBehavior="submit"`). Phone: Return inserts a newline, the arrow sends. iPad keyboard: Enter sends, Shift+Enter newline |
| C3 | Send button, disabled when empty, labelled "Queue message" while busy | `AiPanel.svelte` | `ai-send` | Works | Same. Label is accessibility only |
| C4 | Stop while the agent works | `AiPanel.svelte` | `ai-cancel` | Works | Same |
| C5 | Send guard: no agent installed, choose an agent, connecting (message kept) | `sendBlock` in `ai-view.ts` | `ai-agents`, `ai-state` | Missing | Inline strip above the composer |
| C6 | Empty chat: agent mark and three suggestion chips | `SUGGESTIONS` in `ai-view.ts` | none | Done | Seen on the simulator. |
| C7 | Message sent while busy is queued, shown as "Sending at next step" or "Queued" | `AiPanel.svelte` queue block | `ai-queue` -> | Works | Same. Never seen on a phone: Claude takes a message sent mid-turn at once, even while a request waits, so the host never queues it. Only a provider without steering queues, and none was run. Covered by unit tests |
| C8 | Edit a queued message (Enter saves, Esc cancels) | `onQueuedKey` | `ai-queue-edit` | Missing | Tap the queued row to edit in place, Done saves |
| C9 | Remove a queued message | queue block | `ai-queue-remove` | Works | Swipe row or the Remove button already there |
| C10 | Plus menu "Add context" with grouped rows | `AiPanel.svelte` `ai-plus-menu` | none | Works | Seen on the simulator against a real computer, 2026-12-22. | Bottom sheet. The button exists and does nothing |
| C11 | Add images (max 5, 5 MB, only if the agent reads images, else hint "This agent can't read images") | `ai-images.ts`, `attachments.ts` | `ai-send` (`images`), `ai-state` (`images`) | Partly | Photo library and camera. Thumbnail strip with a remove button. Needs X5 on the relay Seen on the simulator against a real computer, 2026-12-22: library pick of HEIC, GPS and 23 MB pictures, preview strip with remove, full-screen look, three pictures sent and described by Claude, no location data on the computer, offline refusal keeps text and pictures. Camera: our own screen on expo-camera (take, look, use or retake, flip, close), never the system picker, which aborts the app where there is no camera. Seen on the simulator: it opens, shows the simulator test frame, Use puts the picture in the strip, a refused permission is explained with a button to Settings. The real lens, flip and the permission prompt text are not seen: only on a real phone. |
| C12 | Attach files (max 10, 20 MB, per-kind rules) | `attachments.ts` `KINDS` | `ai-send` (`files`) | Works | Seen on the simulator against a real computer, 2026-12-22. | Document picker, and the system Share sheet to Feega (SPEC phase 4) |
| C13 | Paste an image, drop files | `onpaste`, `ondrop`, `ai-intake.ts` | `ai-send` | Partly | "Paste" row in the plus sheet (clipboard). iPad drag and drop later "Paste" row seen on the simulator, 2026-12-22, only with nothing to paste ("There is no picture to paste."). Pasting a real image was not seen. Drag and drop not built. |
| C14 | Refusal notices (too big, too many, unreadable) | `admit` in `attachments.ts` | none | Works | Seen on the simulator against a real computer, 2026-12-22. | Red lines under the strip, same wording |
| C15 | Screenshot of the page | `shoot`, `capture` prop | none | Missing | Only with the editor WebView (section 4). Capture the WebView |
| C16 | Selection chip: the selected element rides with the message, removable, re-addable | `chipView` in `ai-chip.ts`, `context` prop | `ai-send` (`context`) | Missing | Chip above the box. Filled by the editor WebView through the embedder bridge (section 4) |
| C17 | Connectors row (connect apps, needs sign-in, team level) | `connectors.svelte`, `ConnectorsDialog.svelte`, `ConnectCard.svelte` | `connect-app`, `connected-apps` -> | Missing | Sheet with the list. Connect opens the OAuth page in the system browser |
| C18 | Draft handed in from other places (Tweak in Swipe, ask pill, "another version") | `aiDraft`, `aiRun` in `ai-state.svelte.ts` | none | Missing | Open the chat with the text in the box |

### 1.2 Messages and streaming

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| M1 | Agent text streams in, whole turn grouped | `heard` in `host/ai/transcript.ts` | `ai-event` text -> | Works | Same |
| M2 | Markdown: headings, lists, tables, code, inline code, bold, italic, links | `ai-markdown.ts` | none | Works | Same (`m/markdown.ts`) |
| M3 | Rich markdown: quote, rule, inline images and video, copy button on code, file chips, `feega:` link chips (table, view, board, element) | `ai-markdown.ts`, `file-chip.ts`, `chat-links.ts` | `file-refs`, `artifact-get` | Partly | Copy button top-right of a code block. File chip opens the read-only file view (T1). Link chips open the editor WebView at that object, hidden until section 4 ships Copy button on code seen on the simulator, 2026-12-22: the pasteboard held the code after the tap. Other parts of the row not built. |
| M4 | Your message shows the element chip and the images you sent | `AiPanel.svelte` user block | `ai-chat` -> `items[].context`, `images` | Works | Same, image tap opens the lightbox Seen on the simulator against a real computer, 2026-12-22: sent pictures show above the text, tap opens the full-screen look. The element chip is separate. |
| M5 | Fetch sent images lazily by hash | `unseenImages`, `ai-image-get` | `ai-image-get`, `ai-image-data` -> | Works | Placeholder, then image. Over 1 MiB needs X6 Seen on the simulator against a real computer, 2026-12-22: after a relaunch the pictures load from the computer by hash. Over 700,000 characters the phone says the picture is too big to show. |
| M6 | "Thinking" dots when busy and nothing visible yet | `isThinking` | `ai-state` -> | Missing | Same |
| M7 | Activity line ("Working", with the agent avatar) in Conversation detail | `activityOf` in `chat-activity.ts` | none | Missing | Same, pinned under the last message |
| M8 | Thought blocks, collapsed "Thinking" (Full detail only) | `ItemKind.Thought` | `ai-event` thought -> | Missing | Disclosure row |
| M9 | Tool row: status icon and title | `ItemKind.Tool` | `ai-event` tool -> | Works | Same |
| M10 | Tool detail: line diffs, command, paths (Full detail) | `diffs` snippet, `lineDiff` | `ai-event` tool -> (`diffs`) | Works | Tap a row, sheet with the diff, horizontal scroll Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| M11 | Screenshots produced by tools | `toolPictures` | `ai-image-get` | Missing | Under the row, tap to enlarge |
| M12 | Plan checklist | `ItemKind.Plan` | `ai-event` plan -> | Missing | Checklist card |
| M13 | "Changed N files" chip after a turn, expands to diffs (Conversation detail) | `changesAt` in `chat-activity.ts` | none | Works | Chip, tap opens the diff sheet Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| M14 | Chat detail: Conversation, Steps, Full (one global setting) | `chat-detail.ts`, `AgentSettings.svelte` | `setting` (`chat-detail`), `settings` -> | Works | Segmented control in the thread menu. The phone shows what the setting says, same as the desktop Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| M15 | System notes and the "Stopped" line | `ItemKind.Note`, `STOPPED` | `ai-event` notice, done -> | Works | Same |
| M16 | Error row and Retry on the last one | `ItemKind.Error` | `ai-retry` | Done | Error row and Retry seen on the simulator, Retry clears the error and the chat runs again |
| M17 | Agent-to-agent messages ("Designer sent a message", "replied", Open run) | `PeerMessage.svelte` | `ai-chat` items kind `peer` | Missing | Collapsible row, Open run pushes that chat |
| M18 | Feega-authored task messages with connect cards | `item.origin`, `item.connect`, `ConnectCard.svelte` | `connect-app` | Missing | Card inline, Connect opens the system browser |
| M19 | Follow the bottom while streaming, stop following when you scroll up | `followBottom` | none | Done | Seen on a 200-line answer: scrolling up while it streams stops the follow, the arrow button returns to the end (agent-h1-away, agent-h2-end). |
| M20 | Tap an image to enlarge | `zoomed` in `AiPanel.svelte` | none | Missing | Full-screen viewer, pinch and swipe down |

### 1.3 Tools and files

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| T1 | A file path in a reply opens the file in the code editor at the line | `openChip`, `OpenFile` | `open-file` (opens on the computer) | Works | Read-only file view (text, line range highlighted). `agent-file` with `AgentAsk.Read` already returns project file text (`host/session.ts` `AgentFile`): confirm it can serve this, else X7 Seen on the simulator against a real computer, 2026-12-22. |
| T2 | Which paths in a reply exist and are safe to show | `unaskedPaths`, `file-refs.svelte.ts` | `file-refs` -> | Missing | Same, invisible |
| T3 | Open the same file on the computer | `ShowFile` | `show-file` | Missing | "Show on computer" in the file sheet. Rarely wanted, cheap |

### 1.4 Permissions and questions

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| P1 | Permission card: action title with the agent name, diffs of what it will change | `cardTitleOf`, `diffs` snippet | `ai-event` permission -> | Partly | Title and two buttons today. Add the diff, collapsed Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). The card is pinned above the composer and stays visible with the keyboard open (compact: what is asked and the buttons in one row). The path is shown relative to the project; the keyboard is no longer closed. Seen on the simulator against a real `npx feega` and real Claude, 2026-12-22. |
| P2 | All the agent's options, reject first (for example Allow, Allow always, Reject) | `item.options.sort` | `ai-answer` (`optionId`) | Partly | App picks the first allow and the first reject, other options are lost. Show every option, stacked, reject on top |
| P3 | Questions from the agent are permission items with options. There is no free-text answer in the protocol | `OptionView`, `agent-session.ts` | `ai-answer` | Partly | Same card as P1. A free-text answer would need a host change and is not on the desktop either |
| P4 | Answered card disappears at once | `aiAnswered` | `ai-answer` | Works | Same Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). Allowed and refused both leave the card at once. |
| P5 | Approvals policy: Ask every time, Allow edits and ask for commands, Auto | `POLICY_ROWS`, `Sheet.Approvals` | `ai-policy`, `ai-policy` -> | Partly | Sheet. Global, shared with the desktop Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| P6 | Agent mode (per chat, from the agent's own list) and the "Rules off" banner | `Sheet.Mode`, `rulesOff`, `RULES_OFF_NOTICE` | `ai-mode`, `ai-event` modes -> | Partly | Sheet, banner under the header Seen on the simulator against a real `npx feega` and real Claude (2026-12-22): the sheet section is titled "Claude Code mode", apart from the Approvals sheet. |
| P7 | "Needs you" marker in lists, header, rail | `ChatRow.waiting`, `statusOf` in `agent-status.ts` | `ai-chats` -> | Partly | Header derives it from items. List ignores `waiting`. Sort needs-you first, like `chat-list.ts` |
| P8 | Push when an agent waits for you | `host/push/phone-push.ts` | server `/api/v1/me/devices` | Partly | App registers token, sends `viewing`, routes taps and deletes on sign-out (`mobile/src/notify`); built and tested, needs EAS `projectId` in `mobile/app.json` and a real phone test (section 2, X9) |

### 1.5 Agents and models

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| A1 | List of installed agents with status dot, "Not installed" list with the install command | `Popover` `ai-agent-menu`, `AcpAgent` | `ai-agents` -> | Partly | Sheet. Install command is selectable text Seen on the simulator in demo mode only, not yet against a real computer. |
| A2 | Start a chat with a chosen agent. Today the app always starts `claude` | `newChat`, `defaultAgent` | `ai-start` or `ai-send` (`run`) | Partly | Agent picker in the New chat sheet, remembers the last used Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| A3 | Switch the agent in a running chat, history carried over | `pick`, `host/ai/handoff.ts` | `ai-switch` | Done | Sheet with confirm, team agents and providers. Seen on the simulator against a real computer, Claude Code to Designer and back, history kept. |
| A4 | Model and reasoning effort: highlighted models, "More models", effort | `modelChip`, `highlightModels`, `Sheet.Models` | `ai-config`, `ai-event` config -> | Partly | Sheet, two levels. Chip in the composer shows "Model, effort" Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| A5 | Model upgrade offer ("A newer model is available", Switch, dismiss) | `upgrade-line.ts` | `ai-upgrade` ->, `ai-upgrade-switch` | Partly | Line above the composer. Built and tested, not seen yet (the host offered no newer model). |
| A6 | Header with agent avatar, name, status dot (Connecting, Ready, Working) | `statusOf`, `AgentAvatar` | `ai-state` -> | Partly | Header shows agent, title, state. No dot, no Connecting |
| A7 | Team agents (Designer, Developer, SEO & GEO, Growth): one rail, chats per agent, latest chat opens | `AgentRail.svelte`, `agent-open.ts`, `agents/agent-def.ts` | `agent-defs-list`, `agent-defs` ->, `ai-start` (`slug`) | Partly | "Agents" row at the top of Chats: horizontal chips, tap opens the latest chat, long-press New chat or Edit Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| A8 | Show, hide and turn off an agent (eye and power, confirm if it has chats), search, scan and import agents found on the computer | `AgentMenu*.svelte`, `agent-import-*` | `agent-state-set`, `agents-found-list`, `agent-import-add`, `-ignore`, `-restore`, `-rescan` | Partly | Screen "Agents" under Settings, two toggles per row Seen on the simulator against a real `npx feega` and real Claude (2026-12-22). |
| A9 | Edit an agent: name, role, runs on, instructions, delete | `AgentSettings.svelte` | `agent-def-save`, `agent-def-remove` | Missing | Form screen, delete with confirm |
| A10 | Unread count and status per agent (needs reply, working, done) | `agent-status.ts`, `agentFocus.unread` | `ai-chats` -> | Partly | "N to answer" and "working" per agent in the agent lists, tested, not seen. Unread count still missing. Unread is kept by the editor in prefs (`agentUnread`), the phone keeps its own |
| A11 | Chat footer: model name, context meter, breakdown by category | `ChatFooter.svelte`, `context-usage.ts` | `ai-event` usage ->, `ai-chat` (`usage`) | Done | Meter beside the model chip, tap opens the sheet. Seen against a real computer. |
| A12 | Skills and MCP servers the agent has (searchable list) | `AgentTools.svelte` | `agent-tools-ask`, `agent-tools` -> | Missing | Read-only list in the agent screen |

### 1.6 Background work and subagents

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| B1 | "N agents working" line, list by kind (Subagent, Worktree run, Delegated agent, Routine, Team agent) with parent, elapsed time, status | `BackgroundIndicator.svelte`, `background-agents.ts`, `background-kinds.ts` | `ai-chats`, `subagents`, `agent-runs` ->, routines | Works | Seen on the simulator against a real computer, 2026-12-22. | Line above the composer, tap opens a sheet. In the Chats list the same count as a badge |
| B2 | Open a background item (its chat) | `backgroundPorts.show` | `ai-open` | Done | Row tap pushes that chat |
| B3 | Stop a worktree run, a delegated agent or a team agent (subagents and routines cannot be stopped) | `BACKGROUND_KINDS[...].stop` | `agent-run-reject`, `ai-cancel` (`chat`) | Done (2026-12-22: worktree run and delegated agent stopped from the phone, row gone; seen) | Stop button in the row, confirm for a run |
| B4 | Subagent tool calls nested under their parent call | `ToolView.subagent`, `.parent` | `ai-event` tool -> | Missing | Indented rows |
| B5 | Delegated chats are hidden from the main list and reachable from the parent | `ChatRow.parent`, `projectRows` | `ai-chats` -> | Done | Seen on the simulator: delegated chat hidden from the list, shown when searching |

### 1.7 Artifacts

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| R1 | Images in a reply as a thumbnail grid | `Artifacts.svelte` `thumbs` | `file-refs`, `artifact-get`, `artifact-data` -> | Works | Grid, tap opens the viewer Seen on the simulator against a real computer, 2026-12-22. |
| R2 | Viewer with previous and next over all images in the chat, Esc closes | `lightboxOf`, `keys` | none | Works | Full screen, swipe between, swipe down closes Seen on the simulator against a real computer, 2026-12-22. |
| R3 | Video player inline | `Inline.Player` | `artifact-data` -> | Missing | Native player. Large files need X6 |
| R4 | HTML artifact in a sandboxed frame scaled from 1280 px, open to read | `Inline.Frame`, `FRAME_WIDTH_PX` | `artifact-data` -> | Works | WebView with no network, `originWhitelist=[]`, scaled to the card width Seen on the simulator against a real computer, 2026-12-22. |
| R5 | Markdown note card (title and six lines), open to read | `Inline.Reader`, `previewOf` | `artifact-data` -> | Works | Card, tap opens the rendered note Seen on the simulator against a real computer, 2026-12-22. |
| R6 | Add an image or note to a board ("Add to board", pick a board or New board) | `addToBoard`, `artifact-board.ts` | `boards` (`id`, `ask`) | Missing | Action sheet on the viewer. Boards list is in section 4 |
| R7 | Reveal in Finder, Open with the default app | `ShowFile` | `show-file` | Missing | Replace with the system Share sheet (save to Photos, Files, send). "Show on computer" as the last row |
| R8 | Pending placeholder while bytes load | `pending` classes | `artifact-get` | Missing | Skeleton card |

### 1.8 History and import

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| H1 | Chat list: agent glyph, title, running dot, age, current highlighted | `historyView` snippet | `ai-chats` -> | Partly | List exists with title, last line, age (wrong, see 0.6), running. No glyph set, no waiting |
| H2 | Search chats | `chatQuery` | none | Done | Seen: search field, matches and empty result |
| H3 | New chat | `newChat` | `ai-start` | Works | Header icon |
| H4 | Open a chat | `openChat` | `ai-open` | Works | Tap row. Must send a `request` id (0.3) |
| H5 | Rename a chat | `beginRename`, `commitRename` | `ai-rename` | Done | Seen: swipe and long press, title changed on the computer |
| H6 | Delete a chat | `ai-chat-delete` | `ai-delete` | Done | Seen: swipe and long press, asked twice, gone on the computer |
| H7 | Import a conversation: recent Claude Code and Codex sessions for the project, Resume or Summary, continue with another agent | `ImportDialog.svelte`, `host/import-chat/plan.ts` | `import-list`, `import-sessions` ->, `import-session`, `import-result` -> | Done | Seen: Resume and Summary with a real claude -p session, original file hash unchanged after each. Paste and file import not built |
| H8 | Import by paste or by file (10 MB max) | `ImportDialog.svelte` | `import-text` | Missing | Paste box, document picker |
| H9 | Imported part shown as one collapsed block | `ImportedTranscript.svelte` | `ai-chat` items with `imported` | Done | Seen: one block, opens to the lines |
| H10 | The host knows which chats you are looking at (no push for them, no unread) | `viewing.report` | `viewing` (`chats`, `focused`) | Partly | Phone sends nothing: the host keeps one viewing board per computer, a phone report would overwrite the desktop window and expire after 60 s. Seen-marking stays on the phone |
| H11 | Chat window states: floating, docked left or right, minimised, expanded; drag, resize, snap | `chat-windows.ts`, `ChatWindow.svelte`, `ExpandedChats.svelte` | `prefs` | Missing | Not copied. One chat per screen; "minimise" is Back, "expand" is the normal view |
| H12 | Expanded chat shows the app preview beside it ("Show app") | `ExpandedChats.svelte` | `tree-warm`, `tree-preview` -> | Missing | "Preview" button opening a full-screen WebView of the app (section 4 for how it is reached) |

### 1.9 Worktrees

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| W1 | Footer says where the agent works: "main checkout" or "worktree ab12", branch, state dot | `ChatFooter.svelte`, `chat-worktree.ts` | `agent-runs` ->, `git-branches` -> | Done | Same line under the composer |
| W2 | Follow: switch the editor to that worktree | `agent-run-enter`, `tree-switch` -> | `agent-run-enter`, `agent-run-leave` | Missing | This changes the checkout on the computer. Label it "Show on computer" and confirm. On the phone itself "Preview" is the useful verb |
| W3 | Stop and discard the run, with a confirm | `onstop` | `agent-run-reject` | Done | Button in the footer sheet, confirm |
| W4 | Run banner: Follow, Back to main checkout, Apply | `RunBanner.svelte` | `agent-run-enter`, `-leave`, `-approve` | Done (Apply and conflict reason seen) | Card above the composer, same three actions |
| W5 | "Review in Swipe" link on a run line | `runLine`, `swipe.open` | `agent-runs` -> | Done | Link opens the Swipes tab on that card |
| W6 | Branches and worktrees panel: rows with running dot, review badge, PR link, compare, closed ones | `WorktreePanel.svelte` | `trees` ->, `tree-open`, `tree-compare`, `tree-merge`, `tree-discard` | Missing | Screen "Worktrees", rows tappable. Merge and discard behind confirm |
| W7 | Start an agent task in its own worktree | `start()` in `WorktreePanel.svelte` | `tree-task` (`prompt`, `agent`) | Missing | "New agent task" sheet, prompt box and agent picker |
| W8 | Branch menu: switch, create, commit list, check out a commit | `BranchMenu.svelte` | `git-switch`, `git-branch-new`, `git-checkout-commit` | Missing | Read-only branch name in the footer. Writes are in section 3 |

### 1.10 Swipe proposals

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| S1 | Deck of proposals with agent, line, route, file count, PR link | `ReviewDeck.svelte`, `review-deck.ts` | Works | Partly | Seen on iPhone simulator: deck-04-card |
| S2 | Run cards: a worktree run waiting for review appears in the deck with its summary, files (8, then "+n more") and PR | `deckOf`, `reviewableRuns`, `run-card.ts` | `agent-runs` -> | Done | Same card |
| S3 | Before and after of the page, route pager, hold to see before | `ReviewDeck.svelte` iframes | Works | Missing | Seen, both pictures: deck-04-card |
| S4 | Accept (right, button, `ArrowRight`) | `ondecide` in `App.svelte` | Works | Partly | Seen, file changed: deck-05-accepted-undo |
| S5 | Discard (left); on a card with several takes, discards all of them | `reviewed` in `App.svelte` | Works | Partly | Seen: deck-08-discard-chip |
| S6 | Another version (down, `ArrowDown`) | `run-verdict.ts`, `askAiAbout` | Works | Missing | Seen: deck-12-another |
| S7 | Tweak (up, `ArrowUp`): open the work by hand, chat gets the proposal as context | `editTake`, `proposalContextOf` | Works | Missing | Seen: deck-13-tweak-sheet |
| S8 | Decide later, move to the back (`L`) | `deferCard` | Works | Missing | Seen: deck-11-later |
| S9 | 4 s undo window before accept or discard commits | `UNDO_WINDOW_MS` | none | Works | Same |
| S10 | Drag with tilt, stamps, 90 px commit | `DRAG_COMMIT_PX` | none | Works | Same |
| S11 | Several versions of one proposal (takes), pager | `card.takes` | `proposals` -> | Missing | Dots and swipe inside the card |
| S12 | "n left", progress bar, empty state | `ReviewDeck.svelte` | Works | Works | Seen: deck-10-undone |
| S13 | Badge with the number waiting | `swipe-badge` | Works | Missing | Seen: deck-11-later |
| S14 | Overview panels: summary of the period, flows, routines, widgets | `SwipeOverlay.svelte` | `proposals` (`overview`), `flows`, `routines` | Missing | Below the deck, read-only |
| S15 | Push for a new proposal | `phone-push.ts` | server | Partly | App registers push token, routes `swipes?focus=<id>` to that card, and skips duplicate local arrival notices while keeping the badge and 30 min reminder; built and tested, needs EAS `projectId` in `mobile/app.json` and a real phone test (X9) |

### 1.11 Settings and memory

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| G1 | Agent memory: two scopes (agent, project), editable text, version check, pending notes to approve or reject | `AgentMemory.svelte` | `memory-ask`, `memory-save`, `memory-decide`, `memory` -> | Missing | Text screen per scope, pending list with two buttons |
| G2 | "Agent proposes a skill", Accept or Dismiss | `SkillProposals.svelte` | `skill-decide`, `skill-proposals` -> | Missing | Card at the top of the thread |
| G3 | Phone push settings (answers, finished, proposals, hide titles) | `PUSH.md` | `/api/v1/me/devices` | Partly | Notifications section in `mobile/app/settings.tsx` with four switches and PATCH rollback, shown when registered; built and tested, not seen on a real phone |
| G4 | Usage and chat detail are global and shared with the desktop | `ai-usage.ts`, `setting` | `setting`, `settings` -> | Missing | Same values, one source |

### 1.12 Voice

| # | Ability | Desktop code | Host | State | Phone |
|---|---|---|---|---|---|
| V1 | Dictation into the box: preparing, listening, transcribing, denied, failed, level ring, Esc stops | `MicButton.svelte`, `dictation.svelte.ts` | `dictate-probe`, `dictate-start`, `dictate-stop`, `dictation` -> | Missing | The desktop runs on the computer's microphone. The phone must use its own: on-device speech, same button, same states, no host message |
| V2 | One-time voice download with consent | `VoiceConsent.svelte` | `voice-accept`, `voice-offer` -> | Missing | None: see section 3 |
| V3 | Talk: speak while pointing at elements, message carries a timeline | `TalkButton.svelte`, `talk-message.ts` | `talk-start`, `talk-stop`, `talk` ->, `talk-done` -> | Missing | Needs the editor WebView for the pointing. Later, section 4 |

## 2. Missing abilities: does the host already send what is needed?

**Over LAN: yes for almost everything.** The phone is a host socket (0.1), so every message in the tables above is already accepted and answered. No host change is needed for the C, M, T, P, A, B, R, H, W, S, G and V rows except X2, X3 and X7 below.

**Over the relay: yes, for the owner's own device only** (X1, done), limited to the kinds in `phone-standing.ts`. A row that needs a kind outside that list grows the list, on LAN and relay at once.

| ID | Need | Today | Change | Files |
|---|---|---|---|---|
| X1 | Done. Chat over Remote and Cloud for the owner's device only: grant in the attach reply, verified by the host against the server, one allow-list (`phone-standing.ts`) | Gate drops every `ai-*`, `proposal-*`, `agent-run-*`, `import-*`, `tree-*`, `memory-*`, `agent-*`, `viewing`, `setting`. View filter hides every chat message | A visitor kind for the owner's own device (role claim in the attach ticket) with a row per chat kind in both tables. Do not widen the existing editor and viewer roles: shared teammates must not read chats | `host/share/gate.ts` (`RULES`), `host/share/view-filter.ts` (`VIEW_RULES`), `packages/share-protocol/src/visitor.ts` (role), `src/lib/server/cloud/host-attach.ts` (role in the ticket), `host/share/visitor-registry.ts` |
| X2 | A phone opening a chat must not move the desktop panel | `ai-chat` is broadcast. Desktop adopts any reply nobody claimed | In `aiHeard`, drop an `ai-chat` that carries a `request` this view did not make. App sends `request` on `ai-open`, `import-*` | `wv/ai-state.svelte.ts` (the `shown.length === 0` branch), `m/transport/host.ts` |
| X3 | Before and after of a proposal | `proposals` rows carry `variant`, the desktop builds a `localhost` URL. App gets `beforeUrl: ''` | Host sends a reachable picture (PNG) of before and after per proposal, on demand | `host/proposals/`, `msg` `ToView.Proposals`, `ToHost.ProposalsList` |
| X4 | Everything mapped from `ChatRow` (`waiting`, `queued`, `parent`, `cwd`, `last`) | Sent already | None, app only | `m/transport/host.ts` |
| X5 | Attachments over the relay | 1 MiB per message | Chunked upload: `ai-upload-chunk` plus `ai-send` referencing the upload id | `msg`, `host/ai/attachment-files.ts`, `packages/share-protocol/src/limits.ts` |
| X6 | Big images, videos and artifacts back to the phone over the relay | `artifact-data` and `ai-image-data` carry base64 in one message | Chunked read with a range | `host/session.ts` (`ArtifactGet`), `host/ai/image-store.ts` |
| X7 | Read a project file as text for T1 | `agent-file` (`AgentAsk.Read`) exists for agent asks | Check it can be called by the phone socket. If not, a `file-read` message limited to project files | `host/session.ts` (`AgentFile`), `host/ask-first/` |
| X8 | A paired phone limited to what a phone needs | Phone socket has host standing: git push, deploy, delete are accepted | Allow-list of `ToHost` kinds and of `ToView` kinds for `/phone` sockets, same shape as `VIEW_RULES`. Also cuts the traffic of patches and previews the phone ignores | `host/editor-server.ts` (`adopt`), new table next to `host/phone/` |
| X9 | Push | Host sender `host/push/phone-push.ts`, server routes `src/routes/api/v1/me/devices`, and app registration, `viewing`, tap routing and settings (`mobile/src/notify`) are built | Real delivery still needs EAS `projectId` in `mobile/app.json`, APNs/FCM credentials, and confirming the server migration is deployed | `mobile/src/notify/`, `src/routes/api/v1/me/devices/` |
| X10 | Per-chat `chat` field on `ai-answer`, `ai-mode`, `ai-config`, `ai-retry`, `ai-cancel` | Accepted already | App must always send it, otherwise the host acts on the desktop's active chat | `m/transport/host.ts` |

One more thing the host does not provide: **the editor over LAN**. See section 4.

## 3. What makes no sense on a phone

Short on purpose. Everything else in section 1 must exist.

| What | Why |
|---|---|
| Floating, docked, minimised windows; drag, resize, snap (H11) | A phone shows one chat. Navigation replaces it |
| Voice download consent (V2) | Desktop dictation needs a helper downloaded to the computer. Phone speech is on the device |
| Native file dialog on the computer (`ai-pick-image`) | The phone has its own picker. The message stays unused |
| Branch switching, branch creation and commit checkout (W8 writes) | They change the checkout under a running dev server while nobody is at the machine. The phone shows the branch, read-only |
| Onboarding tips of the desktop rail (`AgentTour`, `RailTip`, `StarPrompt`) | Tied to desktop layout. The app has its own onboarding |
| Keyboard shortcuts as such | Each has a button. Hardware keyboard on iPad may add them |

## 4. The editor and boards on the phone

The user wants both in the app, secondary to chats. Reusing the real editor is the right call. Nothing below was run on a device.

### 4.1 What exists

- The editor has a phone layout. `layoutOf(width)` in `wv/phone.ts` returns `Phone` at 600 CSS px or less. `App.svelte` then shows three panes slid horizontally (`data-testid="phone-left"` Layers, `phone-preview`, `phone-right` Properties), a bottom bar, a page-options sheet (`PhoneSheet.svelte`), and hides the desktop-only edges, strips and toolbar. A WebView in the app is about 390 px wide, so it gets this layout with no change.
- `react-native-webview` is already a dependency and `m/ui/PageFrame.tsx` already wraps it.
- The editor is a plain web page: `host/editor-server.ts` serves `/`, `/panel.js`, `/panel-chunks/*.js`, `/panel.css` and a socket. People already reach it in a browser through the relay.

### 4.2 Can the app open it in a WebView through the paired connection?

| Connection | Answer | What blocks it |
|---|---|---|
| **Remote and Cloud (relay)** | Yes, with app work only. Prove it first | See the list below |
| **LAN pairing** | No, host work needed | The editor is not served on the phone listener |

Relay path, as the code stands:

1. App calls `POST /api/v1/hosts/{id}/attach` with the Supabase Bearer token (`src/routes/api/v1/hosts/[id]/attach/+server.ts`). It returns `{ url, role, expiresIn: 600, hostKey }`. `url` is `https://{sid}.<visitor base>/__feega/auth?token=<60 s ticket>&next=/` followed by `#hk=<host key>` (`src/lib/server/cloud/host-attach.ts`, `hosts.ts`).
2. The WebView loads `url`. The relay (`relay/src/index.ts`, `auth()`) verifies the ticket, sets the visit cookie (`__Host-` prefixed on https, `HttpOnly`, `Secure`, `SameSite=Lax`) and answers 302 to `next`. The cookie is stored in the WebView, so the page and its socket carry it with no app code.
3. The relay then serves the editor and its socket to that visitor. The editor opens `wss://<same host>` and, with `#hk`, seals the socket end to end (`wv/host.ts`, `packages/share-protocol/src/sealed-socket.ts`). The 302 keeps the fragment by the URL spec: **verify on a device**, it is the first thing to test.
4. The preview works because the relay rewrites `ToView.App` to the visitor origin (`toVisitorApp` in `view-filter.ts`) and serves the app through it.

What the relay path costs:

- **Session length.** The client token lives 10 minutes (`CLIENT_TOKEN_TTL_S`). The editor then reaches `ended` (`onSessionEnded`) and the relay redirects to the web login. The app must catch that navigation (`onShouldStartLoadWithRequest` on the web origin) and call attach again.
- **Visitor filtering.** The editor sees what a visitor sees: `Git`, `Trees`, `Apps`, `Workspace`, all chat messages are hidden (`view-filter.ts`). Its own chat panel will be empty: fine, chats are native. Branch menu and worktree switcher will be blank. With X1 the native side gets the chat; the editor stays a visitor.
- **Role.** `openHostCall` decides `role`. I did not confirm that the owner of an `own` computer gets Editor and not Viewer. If Viewer, selecting works and editing is refused by the gate.
- **Memory.** `docs/cloud-robustness.md` records phone tabs dying on big trees. A WebView has a similar limit (guess, not measured).
- **Store review.** A first-party editor in a WebView next to native screens is common, but remote JavaScript that carries a main feature can be questioned. Keep chats, Swipes and projects native so the WebView is an extra.

LAN path, what is missing (host work):

- `host/phone/phone-server.ts` serves only `/pair` and the socket. The editor HTML, `/panel.js`, `/panel-chunks/*.js` and `/panel.css` are served by `editorServer`, which listens on `127.0.0.1` (`const HOST = '127.0.0.1'`) and rejects any request whose `Host` is not loopback (`rejectsRequest`).
- The editor socket checks `Origin` against `http://127.0.0.1:<port>` and `http://localhost:<port>` (`ORIGINS`). A page served from `http://192.168.x.y:<port>` fails.
- The editor's socket URL has no session (`wv/host.ts` opens `ws://<host>/<SOCKET_PATH>`), while the phone listener demands `?session=`. Needs a cookie set by a first request, like the relay's.
- `ToView.App` carries a `localhost` dev server URL. The phone cannot reach it. The listener needs a reverse proxy to the dev proxy (`host/dev-proxy.ts`), the same job the relay does.
- Plain `http` to an IP: iOS App Transport Security does not apply to IP literals, but the app needs `NSLocalNetworkUsageDescription` in `app.json` (absent on `mobile-finish`). The pairing `fetch` already depends on it.

### 4.3 What works by touch, and what does not (code reading)

| Thing | State | Why |
|---|---|---|
| Panes, bottom bar, sheet, Layers list, Properties fields, buttons | Should work | Plain DOM, click handlers. Designed for the phone layout |
| Selecting an element in the preview | Should work | `onclick={onPick}` on the overlay, taps fire click |
| Hover highlight, tooltips | None | Pointer move only. Acceptable |
| Right-click menu (`oncontextmenu`, `onMenu`) | Probably none | iOS WebKit does not open a context menu event on long-press (guess). Needs a visible button |
| Double-click to edit text (`ondblclick={onDouble}`) | Unreliable | Double-tap is a zoom gesture. Needs an Edit button |
| Pan of canvases (Pages, Flows, Components, Boards) | Not usable | `CanvasShell.svelte` pans with `pointermove` on empty space. No `touch-action: none` on the shell or boards (it is set only in `PluginOverlay`, `EasingEditor`, `ReviewDeck`), so the browser takes the gesture and sends `pointercancel` |
| Zoom of canvases | Not usable | `wheelOf` zooms on `ctrlKey` wheel only. No two-finger handler. Pinch zooms the whole page because the viewport meta (`host/panel-html.ts`) is `width=device-width,initial-scale=1` |
| Moving and resizing board items, resize handles | Not usable | `grab(item, Grip.Move, e)` and grips use `pointerdown` with no touch-action |
| Board list, open a board, "Zoom to fit", "Add text, image, link, doc, view, frame" buttons | Should work | Clicks. `BoardsBar` lives in the Layers pane (`boardsBar` in `App.svelte`) |
| Paste and drop into a board | Not usable | Desktop events |
| Pages canvas on a phone | Unknown | The phone layout is built around the single-page preview. I did not check whether the canvas is reachable |

Small editor changes that fix most of it, all in this repo:

1. `touch-action: none` on the canvas root and board items; `touch-action: manipulation` elsewhere (`wv/CanvasShell.svelte`, `wv/BoardCanvas.svelte`).
2. Two-pointer pinch and pan in `CanvasShell`, feeding the same zoom and pan paths `wheelOf` feeds.
3. `maximum-scale=1, viewport-fit=cover` in the viewport meta (`host/panel-html.ts`).
4. An Edit button and a long-press that opens the context menu (`wv/App.svelte`, `onMenu`, `onDouble`).

### 4.4 Recommendation

1. **Reuse the real editor in a WebView. Do not rebuild it natively.** One screen "Editor" per connected computer, reached from the project row and from "Preview".
2. **Start with the relay.** It needs only app work plus X1 for chat, and it proves cookie, fragment, socket and role on a device before any host change. Cloud machines use the same path.
3. **Bridge the WebView to the native composer.** The editor already tells its embedding page about selection: `TOLD_TO_EMBEDDER = { Selected, Ready }` in `wv/embedder.ts`, used when the editor sits in an iframe on `oh.feega.app`. Add a React Native embedder that receives the same two messages through `window.ReactNativeWebView.postMessage`. That gives C15 and C16 (screenshot and selection chip) and the `feega:` link chips (M3).
4. **Boards second.** Open the board list and a board read-only first (zoom to fit works), then touch fixes 1 and 2 above, then editing.
5. **LAN last,** and only if real users cannot use the relay: serve the editor from the phone listener behind the session cookie, allow its origin, proxy the preview. It is the largest piece and the one with new attack surface.

Risks, in order: the fragment lost on the redirect (test first), the 10-minute session, role of an own computer, touch gaps on canvases, memory, store review.

Update `docs/mobile/SPEC.md`: it says "The editor is out of scope".

## 5. Work order

Each item ships alone. Most useful first. Size: S under a day, M a few days, L a week or more. "Host" marks a host or server change.

| # | Piece | Rows | Host | Size |
|---|---|---|---|---|
| 1 | Fix what is wrong today: real clock for ages, `project` is not `slug`, send `request` on `ai-open` and ignore foreign `ai-chat` on the desktop (X2), always send `chat`, Redo through `ai-send`, map `waiting` | 0.6, H1 list, P7, S6 | X2 (webview) | S |
| 2 | Chat over the relay: owner-device visitor kind in the gate and the filter (X1) | whole chat on Remote and Cloud | X1 | M |
| 3 | Thread fidelity: handle `thought`, `plan`, `peer`; Retry; follow-bottom rule; thinking dots; activity line; chat detail setting | M6-M8, M12, M14-M17, M19 | none | M |
| 4 | Permissions: every option, diff preview, Approvals and Mode sheets, rules-off banner | P1, P2, P5, P6 | none | S |
| 5 | Composer: newline rule, plus sheet, images, files, paste, refusals, send guards, suggestions, queue edit | C2, C5, C6, C8, C10-C14 | H5 for relay | M |
| 6 | Agents and models: agent list, start and switch, model and effort sheet, upgrade line, footer usage | A1-A6, A11 | none | M |
| 7 | History: search, rename, delete, import (sessions, paste, file), imported block, `viewing` | H2, H5-H10 | none | M |
| 8 | Artifacts and rich markdown: file refs, thumbs, viewer, video, HTML, notes, code copy, file view | M3, M4, M11, M20, T1-T3, R1-R5, R7, R8 | H6, H7 | M |
| 9 | Push: register token, deep links to thread and Swipes, `answer`, `finished`, `proposal` | P8, S15, G3 (app built; needs EAS `projectId` & real device) | confirm server (X9) | M |
| 10 | Swipes to parity: run cards, Another, Tweak, Later, takes, badge, PR | S1, S2, S4-S8, S11-S13 | none | M |
| 11 | Proposal before and after pictures | S3 | X3 | M |
| 12 | Background work: indicator, sheet, stop, nested subagents, delegated chats | B1-B5, M17 | none | S |
| 13 | Worktrees: footer, run banner, Follow, Stop, Review in Swipe, worktree list, new task | W1-W7, H12 | none | M |
| 14 | Team agents: rail chips, per-agent chats, show and hide, edit, tools, memory, skill proposals | A7-A10, A12, G1, G2 | none | M |
| 15 | Voice: on-device dictation into the box | V1 | none | S |
| 16 | Editor WebView over the relay and Cloud, session renewal, selection bridge | section 4, C15, C16, M3 links, H12 | none | M |
| 17 | Editor touch fixes: touch-action, pinch, viewport, Edit and long-press | section 4.3 | none (editor) | M |
| 18 | Boards on the phone: list, open, fit, add items, add from a chat artifact | R6, section 4 | none | M |
| 19 | Paired phone allow-list (X8) | 0.1 | X8 | S |
| 20 | Editor over LAN: serve from the phone listener, cookie, origin, preview proxy | section 4.2 | yes | L |
| 21 | Talk | V3 | none | M |
| 22 | Overview panels, connectors, attachments over the relay chunked (X5, X6) if not done earlier | S14, C17 | X5, X6 | M |

Item 19 is small and independent. Do it before the app reaches users outside the team, not at the end.
