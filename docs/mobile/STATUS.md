# Mobile status

Audit on the iOS 26.4 simulator (iPhone 17 Pro), Debug build, Metro on the branch `mobile-finish`. In progress: milestone 1 is not verified.

## Verified on the simulator against a real host

- Paired to a real `npx feega` by pasted link, new chat from the phone (header icon), real Claude Code wrote `hello.txt` (tool step and reply shown), then ran `rm hello.txt` and replied "done". The file changed on the computer both times.
- Not seen: a permission request. The host auto-allowed both actions, so Allow and Reject are only covered by unit tests.
- The sign-in gate and the demo transport no longer hide a paired computer (`src/gate.ts`).

## Works

- The app builds and launches. Chats, Swipes and Projects tabs render with the demo transport (fixture data).
- The Connect screen opens from Settings. "Paste a pairing link" accepts a `feega://pair` link from a real `npx feega` host (`/phone-pairing`).
- The thread view now has permission requests (Allow, Reject), Stop, queued messages and error rows. Covered by unit tests, not yet seen against a real host.

## Fake or wrong

- LAN pairing is lost when the app restarts (kept in memory only). The app falls back to demo data.
- The composer buttons sit under the keyboard in a thread, the return key inserts a new line instead of sending, and the user's own first message is missing after a new chat opens.

- Demo data is shown as if real. Nothing in the Chats list says it is a demo.
- After submitting a pairing link the app went to the onboarding carousel and then the Sign in screen. The Chats list stayed on demo data. Either the pairing did not connect or the connection is not shown. Not yet diagnosed. The route guard in `app/_layout.tsx` only lets a user in when signed in or in demo mode, so a user with a paired computer and no account cannot reach the app.
- Sign in offers only GitHub, Google, email link and "Try the demo". There is no path for "I only want to pair a computer".
- The pairing token lives 120 s and is single use, so a slow paste fails with no clear message.
- In development builds the Expo floating dev button covers the header gear on Chats. Release builds do not have it.
- Relay visitors cannot see any `ai-*` message: `inspect/src/host/share/view-filter.ts` sets them all to `Show.Nobody`. Chat over Remote cannot work until the host forwards them.
- Redo ("another version") has no message in the editor protocol.
- Proposals over the host carry no before and after URLs.

## Missing

Attachments, voice input, worktrees, persistent LAN pairing with a revoke list, push (contract in `docs/mobile/PUSH.md`), first-run empty, loading, error and offline states, Dynamic Type and VoiceOver pass, iPad and landscape, app icon and splash, deep links, `docs/mobile/RELEASE.md`.
