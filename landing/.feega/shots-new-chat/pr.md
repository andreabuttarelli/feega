## What?
Starting a new chat no longer replaces the one on screen. It opens beside it, docked when there is room and floating otherwise, and takes the keyboard. An empty main chat is still reused. Two docked chats now always keep the same 8px gap.

## Why?
People lost sight of a conversation in progress each time they started another one. After moving the chats around, the two docked ones could also touch, with the missing gap showing up on the other side.

## How?
- **New chat**: the main column starts the chat in a store of its own and opens it with the existing `openBeside`. The sidebar's new chat button, the chats list and Cmd/Ctrl+N share this path. The limit of two docked chats stays.
- **Floating chats** start past the docked one instead of covering its message box.
- **Reload**: saved side chats are claimed before the main column picks the latest chat, so a chat no longer moves into the main column and loses its panel.
- **Gap**: the second chat was placed from a box measured during a 14px slide, and nothing measured again afterwards. The place is now read with `offsetLeft`, which ignores the slide.
- **Left edge**: a chat docked on the left assumed a 52px side rail. Without one it covered the page by 40px, and with the sidebar open it sat on top of it. It now starts at the real free edge. With no tab open, the main chat on the right now keeps its gap too.

## Testing?
- `npm run check:touched`: tests, DOM tests, and types of `inspect` and the root all pass.
- `inspect/test/new-chat-beside-e2e.mts` passes in Chromium. It covers new chats from the sidebar and the keyboard, two quick presses, messages staying in their own chat, reload with fast and slow prefs, floating and docking in turns, mouse drags to both edges, no tab open, and a narrow window.
- To reproduce, from `inspect/`: `node build.mjs`, then `FEEGA_TELEMETRY=0 PANEL_PORT=6177 npx vite-node test/new-chat-beside-e2e.mts`.
- Not tested: a real agent (the check uses the fake one), and the packaged desktop app. With the side rail open, only a new chat in a narrow window is covered.

## Evidence (screenshots/videos)
The browser check saves screenshots of each state; set `SHOTS_DIR` to choose the folder. They are not attached here.

<details><summary>Gap between the chats, measured in the browser</summary>

| Case | Before | After |
|---|---|---|
| Two docked chats after a reload | -6px | 8px |
| Left chat and page, main chat on the right | -40px | 8px |
| No tab open, main chat on the right | 0px | 8px |

The second row is measured to the outer box of the page before the fix, and to its visible edge after.
</details>

## Anything Else?
A very fast first mouse move can leave a side chat's header before the drag starts, so the drag is missed. This was there before and is not changed here.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
