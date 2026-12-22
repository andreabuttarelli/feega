# Phone pairing: threat model

A paired phone can run agents on a computer. This is how the pairing is built and what it resists.

## Flow

1. The computer keeps an Ed25519 host key and a host id in `~/.config/feega/phone-pairing.json` (mode 600, `FEEGA_PHONE_BOOK` overrides the path). It also keeps the paired phones (name, public key, last use) and a stable port.
2. `/phone-pairing` opens a one-time token (120 s, closes after 5 wrong guesses) and shows a QR with address, port, token, the host public key and host id.
3. The phone opens `ws://host:port/phone?enroll=1`, runs the sealed handshake (`mobile/src/seal`, X25519 + XChaCha20-Poly1305, host signature checked against the key from the QR), and inside the encrypted channel sends the token, its name and its public key. The private key (one per computer) stays in `expo-secure-store`.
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
