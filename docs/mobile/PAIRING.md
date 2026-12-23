# Phone pairing: threat model

A paired phone can run agents on a computer. This is how the pairing is built and what it resists.

## Flow

1. The computer keeps an Ed25519 host key and a host id in `~/.config/feega/phone-pairing.json` (mode 600, `FEEGA_PHONE_BOOK` overrides the path). It also keeps the paired phones (name, public key, last use) and a stable port.
2. `/phone-pairing` opens a one-time token (120 s, closes after 5 wrong guesses) and shows a QR with address, port, token, the host public key and host id.
3. The phone opens `ws://host:port/phone?enroll=1`, runs the sealed handshake (`mobile/src/seal`, protocol 2: X25519 + ChaCha20-Poly1305, done by CryptoKit through `mobile/modules/feega-seal`, host signature checked against the key from the QR), and inside the encrypted channel sends the token, its name and its public key. The private key (one per computer) stays in `expo-secure-store`.
4. Later connections open `/phone?device=<id>`, seal the same way, and the computer sends a fresh 32-byte challenge. The phone signs `feega-phone-v1 / hostId / deviceId / challenge`. A challenge works once, for 30 s, for that device.
5. Only after that is the socket joined to the editor, with its own standing: two tables (`phone-standing.ts`) list the message kinds a phone may send and receive. Everything else is refused and logged. The `editor` set exists and is not granted.

## Who can reach the listener

Anyone on the same network can open a TCP connection to the port. The listener exists only while a phone is paired or the pairing page has a code open. It answers plain HTTP with 404 and no CORS headers. A WebSocket request is refused if it carries an `Origin` (every browser sends one) or if `Host` is not an IP address or this computer's `.local` name on that port (DNS rebinding). Unauthenticated sockets are capped (8) and cut after 10 s.

## Threats

- **Stolen or sniffed token:** the token travels only inside the encrypted channel, and a sniffer that sees the QR on screen has 120 s and one use. Whoever scans first pairs; this is the one trust-on-first-use step, and the pairing page lists every phone so an unknown one is removed in one click.
- **Sniffed connection:** all traffic is sealed with keys from an ephemeral exchange signed by the host key, with counters against replay. The challenge, the proof and every message are inside it. Metadata (address, port, the device id in the URL) is visible.
- **Replay of an old answer:** challenges are random, single-use and expire; a recorded proof fails on any new connection.
- **Other devices on the Wi-Fi:** they can try to connect and get refused. Without a paired private key they cannot answer a challenge. An impostor host is detected by the pinned host key.
- **Malicious web page:** refused by the Origin and Host checks, and the pairing page's changing routes need a same-origin request.
- **Stolen phone:** its key opens the connection. Remove the phone on the computer: its session ends at once and its key stops working. Unlocking the phone is the protection of the key at rest.
- **A paired phone gone bad:** it holds the `chats` standing only (chats, permissions, proposals, run status). It cannot push, deploy or delete through the editor protocol, but it can ask an agent to do work, which is the point.

## Not covered

An attacker on the network can see that a computer runs Feega and cause denial of service. First scan is trust on first use. Delivered message ids are remembered per phone (last 300) to deliver each message once.

# The owner's phone over the internet (Remote and Cloud)

The same phone, away from home, chats through the relay. It is a separate kind of visitor: the owner's own device. A guest of a sharing link, a teammate, an editor or an org admin never gets it, and the guards that keep them out of the chats are unchanged.

## How the host verifies the owner

1. `POST /api/v1/hosts/{id}/attach` returns, next to the visitor ticket, an `ownerGrant`, only when the signed-in account is `hosts.owner_user_id`. It is a 60 second token naming the host, the account and a one-off id, signed with `OWNER_GRANT_SECRET`. The relay does not hold this key. It travels in the JSON reply, never in the address the relay sees.
2. The phone opens the socket, seals it to the host key (the key comes in the address fragment, which no server receives) and sends `owner-hello {grant}` inside the sealed channel. An unsealed socket is refused.
3. The host asks the server, signed with its own Ed25519 key (`HostAction.Owner`), who stands behind the grant: `POST /api/v1/hosts/{id}/owner`. The server answers yes only if the grant is its own, unexpired and for this host, the account is still the owner, still in the org, and the host is paired, not revoked, with remote access on.
4. The host then checks that the account is the one the relay announced for this socket, and that the grant id was never used (it remembers the ids it has seen). Only then is that socket, and no other of the same account (the editor WebView stays a visitor), an owner device.
5. An owner device may send and hear only the kinds in `host/phone/phone-standing.ts`, the one list a phone paired at home uses. Everything else is dropped, default refuse. Today the phone may say `ai-list`, `ai-start`, `ai-open`, `ai-send`, `ai-cancel`, `ai-retry`, `ai-answer`, `ai-queue-edit`, `ai-queue-remove`, `ai-rename`, `ai-delete`, `ai-mode`, `ai-config`, `ai-policy`, `ai-upgrade-switch`, `files-find`, `boards` (list only), `import-list`, `import-session`, `proposals-list`, `proposal-accept`, `proposal-discard`, `agent-run-approve`, `agent-run-reject`, `agent-defs-list`, `agent-state-set`, `setting`, `settings-ask`, and hear `ai-chats`, `ai-chat`, `ai-event`, `ai-state`, `ai-queue`, `subagents`, `files-found`, `boards-reply`, `import-sessions`, `import-result`, `message-refused`, `ai-agents`, `ai-policy`, `ai-upgrade`, `agent-defs`, `proposals`, `agent-runs`, `settings`. Each `say` is rebuilt field by field, and `phone-scope.ts` keeps files inside the project and chats inside those the phone owns. The editor server applies the same list a second time. Every 15 seconds the host asks the server again; a refusal ends the socket at once (close code 1008), unreachable for 4 checks in a row ends it too.

Messages carry a `cid`: the host forwards a `cid` once, whichever socket it arrives on, and answers `phone-ack` every time. After a lost link the app re-attaches (a new ticket and grant) and resends what was not acknowledged, so nothing is lost or doubled.

## What the relay can see

Everything between the phone and the host after the hello is sealed (X25519 and ChaCha20-Poly1305, protocol 2, host signature checked against the key the server gave the phone over TLS): the grant, the chats, the answers. The relay sees who connects, when, sizes and timing, and the unsealed `e2ee` hello. It cannot read or alter a chat, and a replayed frame is dropped by the counter.

## Threats

- **A guest, teammate, editor or org admin claims to be the owner.** There is no flag to claim: standing comes only from a grant the server will confirm for the owner of this host. A made up, expired, reused or another account's grant is refused, and the socket stays a plain visitor. Tests: `inspect/src/host/share/owner-device.test.ts`, `src/lib/server/cloud/host-owner.test.ts`, `src/routes/api/v1/hosts/hosts.route.test.ts`.
- **A stolen ticket (the cookie link).** It opens a visitor, as before. It carries no grant, so it gives no chat.
- **A stolen grant.** It lives 60 seconds, works once, and only inside a channel sealed to the host key. Whoever holds the account bearer can get a new one, so the protection of the account (sign-in, a locked phone) is the protection of the computer.
- **Replay.** A recorded frame fails the channel counter. A recorded grant fails the one-use ledger of the host and expires. The host proof it uses toward the server is valid for one minute.
- **A compromised relay.** It holds `RELAY_SIGNING_SECRET`, so it can mint visitor tickets and join as a visitor. It cannot mint a grant (another key), cannot read the sealed channel, and cannot make the server say yes. At worst it drops or delays traffic, and sees metadata. A relay that sits in the middle of the sealed hello is detected by the host key pin.
- **A teammate with editor rights.** Keeps what the share gave them: the editor, not the chats. A teammate can also be an org admin and can manage the host in the dashboard, but only `owner_user_id` gets a grant.
- **Revoke.** Remote access off or the host revoked: the next owner check (15 s at most) ends the socket and the server refuses a new attach (`remote_off`, `host_revoked`). Signing out on the phone, or removing the computer in the app, closes the socket at once and drops the saved queue. The relay does not end a connected visitor when its 10 minute client token expires, so the host recheck is what bounds it.

## Not covered

An owner device can start agents and answer their permission requests on the computer: that is the feature. The one-use ledger of grant ids lives in memory, so a host restart inside the 60 seconds of a grant forgets it. A message above 1 MiB sealed (about 768 KB of text) is refused by the app with a plain message; chunking is for later. `OWNER_GRANT_SECRET` must be set on the server for the feature to exist; without it attach returns no grant and the app says so.

A reply to a file the phone asked for (`phone-file-data`) is posted to every owner seat of the session, not only the seat that asked. Two paired phones of the same owner both receive it. Visitors never do. Routing it to the asking seat alone is not done.
