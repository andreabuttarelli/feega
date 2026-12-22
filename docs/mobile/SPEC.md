# Feega mobile

Expo / React Native app in `mobile/`. Chats first, matching the desktop chat 1:1: same items, permission options and diffs, same open and send behaviour. The editor and boards are in the app too, secondary to chats. Swipes sit beside them.

## Screens

| Route | What |
|---|---|
| `(tabs)/index` Chats | Threads list: agent, title, last line, project, age, "Working" in orange while a run is live. |
| `(tabs)/swipes` Swipes | Card stack of agent proposals, mirroring the editor `ReviewDeck`. |
| `thread/[id]` | Messages, tool-step rows, preview cards, proposal cards, composer (text, voice placeholder). |
| `page` | Full-screen WebView of a page. Opened by tapping any preview thumbnail. |

Tabs are Chats and Swipes. Chat is the default. Swipes gets a badge with the ready count once the real transport lands.

### Swipes

Content, actions and states follow `inspect/src/webview/ReviewDeck.svelte` and `review-deck.ts`.

- Card: agent, suggestion title ("Why not cut the clicks from 3 to 1?"), route, change summary, file count, before and after thumbnails. Tap a thumbnail to open it full screen.
- Drag right: accept. Left: discard. Up: another version (the editor's Tweak and Another collapse into Another on a phone, there is no editor to tweak in). Same actions as buttons under the stack. Commit threshold 90 px, same as the deck (`DRAG_COMMIT_PX`).
- Stamps (ACCEPT, DISCARD, ANOTHER) fade in with the drag; the card tilts.
- Accept and discard sit in a 4 s undo window before they reach the transport. Another version is sent at once.
- Progress bar and "n of total". Empty state: "Nothing new right now".
- Proposal states: `ready`, `accepted`, `discarded`, `redoing`. The host owns the editor's `ProposalState` (`ready`, `accepted`, `discarded`, `failed`); `redoing` is the mobile view of a pending redo.
- Gestures: `react-native-gesture-handler` (`usePanGesture`) and Reanimated shared values.

Proposal cards also appear inline in a thread, with accept and reject.

## Transport port

One interface, `HostTransport`, over a socket link. What differs is how the link is opened, chosen by a table (`transport/connect.ts`), never by scattered ifs.

```
Transport
  route: 'host' | 'cloud'
  listThreads(): Thread[]
  history(threadId): Item[]
  watch(threadId, onEvent): Unsubscribe
  send(threadId, text)
  proposals(): Proposal[]
  decide(proposalId, 'accept' | 'discard' | 'redo')
```

Events (`ThreadEvent`): `said`, `delta`, `tool`, `preview`, `proposal`, `finished`. A pure reducer (`state/thread.ts`) folds them into `Item[]`, like `inspect/src/host/ai/transcript.ts`.

`HostTransport` speaks the editor message protocol, not a parallel one: `ai-list`, `ai-open`, `ai-send`, `proposals-list`, `proposal-accept`, `proposal-discard` out; `ai-chats`, `ai-chat`, `ai-event`, `proposals` in (`inspect/src/messages.ts`). Status: working, verified against a real `npx feega` (see Connections).

## Connections

One table row per connection kind (`ConnectionKind`):

| Kind | Link opened by | Route | Status |
|---|---|---|---|
| `lan` | scan the QR code, `POST /pair {token}` for a session, then `ws://host:port/phone?session=` | host | working, host side merged (PR #3923) |
| `remote` | `GET /api/v1/hosts` lists the account's own computers (kind `own`), `POST /api/v1/hosts/{id}/attach` returns a visitor ticket, the relay sets the visit cookie, socket `wss://{visitor origin}/feega-host` with that cookie | host | chat works for the owner's device: attach returns an `ownerGrant` for the owner only, sent as `owner-hello` inside the sealed channel and verified by the host. Proven against a local relay and a real `npx feega` (`relay/e2e/owner-chat.e2e.test.ts`). Not deployed |
| `cloud` | same as `remote` for machines of kind `cloud` | cloud | same |

No new `/api/v1/me` endpoint is needed: `/api/v1/hosts` already returns both kinds.

LAN pairing, host side (`inspect/src/host/phone/`): off by default. `Allow phone` at `/phone-pairing` on the editor server opens a listener on the LAN address with a random port and issues a one-time token (120 s). The token is traded for a session; only a socket carrying a session is adopted into the editor socket, so the phone sees the same messages as the editor. Switching off closes the port and ends every session. Only a same-origin request can switch it on.

Known limits:
- The relay path (`remote`, `cloud`) joins as a visitor, so the host's edit gate applies. Redo is not in the editor protocol yet.
- A LAN pairing is per launch: the token is single-use, so the phone scans again after a restart.
- Proposals over the host carry no before/after preview URLs yet; the card shows title and route.
- Permission prompts from agents are skipped on mobile for now.

Mapping from the host: `ai-chat.ts` and `transcript.ts` items to `Item`; `RunView` (`inspect/src/host/agent-runs/run-view.ts`) and `Proposal` (`inspect/src/host/proposals/proposal.ts`) to `Proposal`. Mobile defines its own types and never imports host code: a test (`src/no-app-imports.test.ts`) fails if `mobile/` imports outside itself.

## Auth

- Supabase sign-in on the project the web app uses (public URL and anon key from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, see `mobile/.env.example`). Magic link, GitHub and Google, PKCE. The return link depends on where the app runs (`src/auth/redirect.ts`): the page origin plus `/auth/callback` on web, the `exp://` link in Expo Go, `feega-mobile://auth/callback` in a build. `feega://` is the desktop app's and is never used. The session lives in `expo-secure-store`, chunked below its size limit, and refreshes automatically. Sign out is in Settings.
- Supabase must allow `feega-mobile://auth/callback`, `exp://**`, and the web origin's `/auth/callback` (`http://localhost:8099/auth/callback`, `http://localhost:8081/auth/callback`).
- The API answers the web build across origins for `http://localhost:8099` and `http://localhost:8081`, or the origins in `MOBILE_WEB_ORIGINS`.
- The token is the Supabase JWT the API already accepts as Bearer (`src/lib/server/cli-auth.ts`). Host and Cloud admission use the same session: org membership decides which hosts the user sees.
- Later: native Sign in with Apple (needs an Apple Developer account; not started).
- Sign-in unlocks Cloud, sync and push. The fixture demo needs none.

## Running the web build against a local web app

1. In the repo root: `npm run dev` (port 5173, uses the Supabase project from the root `.env`).
2. In `mobile/`: `EXPO_PUBLIC_API_URL=http://localhost:5173 npx expo start --web --port 8099`.
3. Open `http://localhost:8099`. Without `EXPO_PUBLIC_API_URL` the app calls `https://oh.feega.app`.

## Push notifications

`expo-notifications`. The device registers an Expo push token with the account (new table, migration, a later ticket). Sent for:

- a new proposal (deep link to Swipes, focused on it, like the deck `focus` prop);
- a finished run (deep link to the thread);
- a run that needs a permission answer.

Sent by the server, because the host may be offline. No push before the registry exists.

## Out of scope

- Phone-specific editor tooling that has no touch form yet (the editor and boards themselves are in scope, after chats): CMS, Flows, git, deploy.
- Running dev servers or agents on the phone.
- Tablets and landscape.
- Store submission and EAS builds.

## Phases

1. This PR: spec, scaffold, fixture transport, tests.
2. Done: LAN pairing, real `HostTransport`, onboarding, login, connection picker, settings. Remote and Cloud chat for the owner: done and proven against a local relay (see PAIRING.md).
3. Push.
4. Voice input, share extension, Swipes badge.
