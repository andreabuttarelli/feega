# Mobile push contract

Version 1. The app builds against this; the server and the host implement it.

Three things notify the phone, nothing else:

| Kind | When | Setting key |
|---|---|---|
| `answer` | an agent waits for a permission answer or a question | `answers` |
| `finished` | a run has finished | `finished` |
| `proposal` | a new proposal is ready in Swipes | `proposals` |

## Auth

Device endpoints take the same Bearer token as the rest of `/api/v1/me`: the Supabase JWT. Every device belongs to the caller. A device of another user answers `404 device_not_found`.

Errors are JSON, `{ "error": "<code>" }`.

## Devices

### `POST /api/v1/me/devices`

Registers the Expo push token of this phone. Idempotent per token: a second call updates the row and `lastSeenAt`. Call it after sign-in and on each app start (the token can change).

```json
{ "token": "ExponentPushToken[xxxx]", "platform": "ios", "settings": { "answers": true } }
```

`platform`: `ios` or `android`. `settings` is optional and partial.

`201`:

```json
{ "device": { "id": "uuid", "platform": "ios", "settings": { "answers": true, "finished": true, "proposals": true, "hideTitle": false }, "lastSeenAt": "2026-12-21T10:00:00.000Z" } }
```

The token is never returned.

Errors: `401 unauthorized`, `400 invalid_device` (token is not an Expo token, or platform unknown), `400 invalid_settings`, `409 token_in_use` (the token belongs to another account: sign that one out first), `503 push_unavailable` (push is not enabled on the server yet; the app keeps working and retries later).

### `PATCH /api/v1/me/devices/{id}`

```json
{ "settings": { "finished": false, "hideTitle": true } }
```

Settings:

| Key | Default | Meaning |
|---|---|---|
| `answers` | `true` | notify kind `answer` |
| `finished` | `true` | notify kind `finished` |
| `proposals` | `true` | notify kind `proposal` |
| `hideTitle` | `false` | the notification body leaves out the chat title, even a named one |

`200` returns `{ "device": ... }`. Errors: `401`, `400 invalid_settings`, `404 device_not_found`, `503 push_unavailable`.

### `PUT /api/v1/me/devices/{id}/viewing`

The phone says which chat is open on screen, so it is not notified about it. Send it when a thread opens (repeat every 30 s while it stays open) and with `{ "chat": null }` when it closes or the app goes to the background. A value expires by itself after 60 s.

```json
{ "chat": "chat-id" }
```

`204`. Errors: `401`, `400 invalid_viewing`, `404 device_not_found`, `503 push_unavailable`.

### `DELETE /api/v1/me/devices/{id}`

Call it on sign-out, before dropping the session. `204`, also when the device is already gone. Errors: `401`.

The server also removes a device by itself when Expo reports `DeviceNotRegistered`.

## What the phone receives

Sent by the server through Expo, to every device of the user whose settings allow the kind. The body never holds code, prompts, file contents or secrets: only the agent name and the kind of event, plus the chat title when the user named the chat. A title taken from the first prompt is never sent, so by default a lock screen reads `Designer` / `Needs your answer`.

| Kind | `title` | `body` | with `hideTitle` |
|---|---|---|---|
| `answer` | agent name | `Needs your answer`, or `Needs your answer in "<chat title>"` | `Needs your answer` |
| `finished` | agent name | `Finished`, or `Finished "<chat title>"` | `Finished` |
| `proposal` | agent name | `New proposal ready` | same |

Several events close together (a 5 s window on the host) become one notification. Its `title` is the agent name when all events share one agent, `Feega` otherwise. Its body counts per kind: `2 finished`, or `2 need your answer, 1 finished`.

Android channel ids: `answers`, `finished`, `proposals`.

### `data`

```json
{ "v": 1, "kind": "answer", "link": "feega-mobile://thread/chat-id", "chat": "chat-id", "count": 1 }
```

| Field | |
|---|---|
| `v` | contract version, `1` |
| `kind` | `answer`, `finished`, `proposal`, or `group` |
| `link` | where a tap goes |
| `chat` | present when the notification is about one chat |
| `proposal` | present when it is about one proposal |
| `count` | number of events folded in |

### Deep links

The scheme is `feega-mobile://`, the one in `mobile/src/auth/redirect.ts`.

| Notification | `link` |
|---|---|
| one chat (`answer`, `finished`) | `feega-mobile://thread/<chat id>` |
| one proposal | `feega-mobile://swipes?focus=<proposal id>` |
| only proposals | `feega-mobile://swipes` |
| anything else grouped | `feega-mobile://` (the Chats tab) |

No notification is sent for a chat the user is looking at: the computer (the editor window has focus and shows that chat, docked, floating or expanded) or the phone (the `viewing` call above).

## Computer to server

Not called by the app. Two ways in, same body, same outcomes:

- `POST /api/v1/me/push`: the signed-in desktop app, VS Code extension or `npx feega` editor, with the user's own Bearer token. It pushes only to the caller's devices. Signed out, nothing is sent.
- `POST /api/v1/hosts/{id}/push`: a paired host (`npx feega host`), with its own proof, the same Ed25519 header as `/api/v1/hosts/{id}/notify`, with action `push`.

### `POST /api/v1/hosts/{id}/push`

Header `x-feega-host-proof`. Body:

```json
{ "events": [ { "kind": "answer", "agent": "Claude", "chat": "chat-id", "title": "Fix the header" } ] }
```

`title` is present only for a chat the user named. `kind` `proposal` carries `proposal` (id) instead of `chat` and `title`. 1 to 20 events. `agent` and `title` are trimmed to 60 characters and stripped of control characters.

`200` or `429`:

```json
{ "outcome": "sent", "devices": 1 }
```

`outcome`: `sent`, `no_devices`, `muted` (every device switched the kind off), `viewing` (every device is looking at it), `limited` (60 messages an hour per user, `429`).

A host can notify only its owner (`hosts.owner_user_id`) and `/me/push` only the caller; the target devices are never chosen by the request.

Errors: `401 invalid_proof`, `410 host_revoked`, `409 not_paired`, `400 invalid_events`, `503 push_unavailable`.

## Off switches

The editor sends nothing when the user is signed out, has no registered device (the server answers `no_devices` and the host stops asking for 10 minutes), `DO_NOT_TRACK` is set, or the editor setting `Notify phone` is off.
