# Mobile status

iOS 26.4 simulator (iPhone 17 Pro), Debug build, real `npx feega` host, real Claude Code.

## Seen working

- Pairing by pasted link, then a new chat from the phone. Claude replied with a list, inline code and a code block, all rendered.
- The user's first message stays in a new chat (`withFirst`).
- The composer sits right above the keyboard, Return sends, the thread scrolls with it.
- The header is the native stack header: no empty bar.
- Demo data carries a "Demo" label and a "Connect your computer" link. A paired computer shows its name and whether it is connected.
- Agent faces match the editor's, in brand orange and electric blue.
- Ages use the real clock. The project is the chat's folder, not the team agent.

## Unit tested, not seen on a device

- Permission cards: every option the agent offers, plus the diff. No real permission request was reached (the host auto-allowed). The card is removed after the answer.
- The phone opens chats with its own `request` id and the desktop ignores snapshots it did not ask for (`ai-state.svelte.ts`, dom test).
- Key generation: `installRandom` throws when no secure random source exists. Not run on Hermes.
- The phone allow-list covers every message these screens send and hear (`phone-standing.test.ts`).

## Not verified

- Persistent pairing on the simulator: reopen after quit, editor restart ("Reconnecting", one delivery), phone removed from `/phone-pairing`. The last attempt after the merge with `dev` ended on the demo list after pairing. Not diagnosed.
- Composer height shrinking back after a send (code added, not re-seen).

## Wrong

- A chat started from the phone still shows on the desktop: `ai-send` has no `request` field.
- Relay visitors cannot see any `ai-*` message (`inspect/src/host/share/view-filter.ts`). Chat over Remote cannot work yet.
- Redo has no message in the editor protocol.
- Proposals over the host carry no before and after URLs.
- The pairing token lives 120 s and is single use; a slow paste fails.
- The Expo dev button covers the Chats gear in development builds.

## Missing

Attachments, voice input, worktrees, push (`docs/mobile/PUSH.md`), loading and error states, Dynamic Type and VoiceOver pass, iPad and landscape, icon and splash, deep links, `docs/mobile/RELEASE.md`.
