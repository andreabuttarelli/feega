# Mobile status

iOS 26.4 simulator (iPhone 17 Pro), Debug build, real `npx feega` host, real Claude Code.

## Seen working

- Pairing by pasted link, then real chats with the computer's name and "connected". Pairing broke on `dev` after lasting pairing: the host refused the `Origin` header React Native always sends, and crashed on large sealed messages (`b64url` stack overflow). Both are fixed and tested.
- Reopening the app reconnects by itself and shows the same chats.
- Editor stopped: "Reconnecting", then "Can't reach", last chats still visible. Started again: it goes on, and a message written meanwhile arrives once, with one reply.
- Phone removed from `/phone-pairing`, also the only one: Settings says "This computer removed this phone. Scan its code again."
- A real permission request with real Claude (`rm hello.txt`, policy ask): Reject left the file, Allow removed it. Every option the agent offers is on the card; it becomes a line after the answer.
- A chat started from the phone no longer changes the chat shown on the desktop (`ai-start` carries a `request`).
- An expired code offers "Try again" and says where the new code is. The Connect screen says "computer"; the relay link sits behind "Advanced".
- The user's first message stays in a new chat (`withFirst`).
- The composer sits right above the keyboard, Return sends, the thread scrolls with it.
- The header is the native stack header: no empty bar.
- Demo data carries a "Demo" label and a "Connect your computer" link. A paired computer shows its name and whether it is connected.
- Agent faces match the editor's, in brand orange and electric blue.
- Ages use the real clock. The project is the chat's folder, not the team agent.
- Key generation runs on Hermes.

## Unit tested, not seen on a device

- The phone opens chats with its own `request` id and the desktop ignores snapshots it did not ask for (`ai-state.svelte.ts`, dom test).
- The phone allow-list covers every message these screens send and hear (`phone-standing.test.ts`).

## Not verified

- Composer height shrinking back after a send (code added, not re-seen).
- After relaunch, a removed phone shows "Can't reach" until Settings is opened, when the host stopped listening with its last phone.

## Wrong

- Relay visitors cannot see any `ai-*` message (`inspect/src/host/share/view-filter.ts`). Chat over Remote cannot work yet.
- Redo has no message in the editor protocol.
- Proposals over the host carry no before and after URLs.
- The Expo dev button covers the Chats gear in development builds.

## Missing

Voice input, camera pictures on a real phone, worktrees, push (`docs/mobile/PUSH.md`), loading and error states, Dynamic Type and VoiceOver pass, iPad and landscape, icon and splash, deep links, `docs/mobile/RELEASE.md`.
