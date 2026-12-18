# 0003 Share traffic goes peer to peer; the relay signals and falls back

## Status

Accepted, 2026-12-18. Approved by the owner.

## Decision

A share link keeps its relay. The relay Worker and the per-session Durable Object become the
control plane: they authorize a visitor, exchange the SDP, and carry the traffic of every visitor
whose direct connection fails. When a direct WebRTC data channel opens, the same frames the relay
carries today (`packages/share-protocol/src/frame.ts`) flow over it instead.

Nothing about authorization moves. The Worker is still the only place that decides who may see
the session.

## Signaling

One request per visitor, no trickle ICE, so the Durable Object holds no connection and idles
after answering.

1. The page loads through the relay as today. The Worker injects `/__feega/p2p/loader.js` into
   HTML responses.
2. The loader fetches `GET /__feega/p2p/config`. The visitor cookie is required: no candidate is
   gathered before this succeeds.
3. The loader gathers candidates and posts `POST /__feega/p2p/offer {sdp}`. The Worker runs the
   exact admission of a relay request (cookie token, same-origin check, closed session, kicked
   user, guest seats and rate, role, session full, host offline), then a per-user offer rate limit.
4. The Durable Object mints `peerId` and `bindKey` (random), reads the fingerprint from the
   offer, and sends the host `PeerOffer {peerId, visitor, sdp, fp, bindKey, expMs, stun}` on the
   host socket. The identity and role in it come from the verified token and the stored role, never
   from the visitor.
5. The host answers `PeerAnswer {peerId, sdp, fp}`. The Durable Object accepts it once, from the
   host socket, for a pending `peerId`, and returns `{peerId, bindKey, sdp, expMs}` to the visitor.
   No answer in 10 s is a 504 and the visitor stays on the relay.

## Data channel

One reliable ordered channel, `feega`, chunks of 16 KiB. The visitor chooses stream ids per peer;
the host keys streams by peer and id. The first message each way is a `PeerHello` control frame
carrying `HMAC(bindKey, label | peerId | visitorFp | hostFp)` computed over the fingerprints each
side sees in its own local and remote descriptions. A mismatch, or no valid hello within 5 s,
destroys the peer. This is the pin: a peer that did not come out of an authorized signaling
exchange, or whose DTLS fingerprint was swapped in transit, cannot produce the proof.

DTLS is mandatory in WebRTC. Every description, offer and answer, must carry one `sha-256`
fingerprint and exactly one `m=application` section: no audio, no video, at most 16 KiB.

## Visitor runtime

The visitor is a browser on `<sid>.<relay domain>`. `RTCPeerConnection` does not exist in a service
worker, so the connection lives in a page and a service worker on the visitor origin hands it
requests.

- **Loader and bridge** (page): hold the peer connection and speak frames. Only the top window
  holds one, so a tab holds one connection and frames never open their own.
- **Service worker** (`/__feega/p2p/sw.js`, `Service-Worker-Allowed: /`): sends `GET` requests
  for static destinations (`script`, `style`, `image`, `font`, `audio`, `video`, `track`,
  `manifest`, `worker`) to a ready bridge over a `MessageChannel`, and lets everything else go to
  the network, which is the relay.
- **WebSockets** (editor channel, HMR) stay on the relay. Moving them needs a `window.WebSocket`
  shim that every page would pay for, and the bytes are in the static files.

Gathering is capped at 1.5 s on the visitor and 3 s on the host. The 4 s attempt budget starts when
the answer is applied, so a slow STUN server delays the attempt, never the page. A failed attempt
is remembered in `sessionStorage` for 10 minutes. The service worker remembers the ready bridge in
memory only: when the browser stops an idle worker, requests use the relay until the page says
ready again.

Documents, `fetch` and XHR, forms and every non-`GET` stay on the relay. A response synthesized in
a service worker cannot set cookies and a service worker cannot attach `HttpOnly` cookies to a
request, so anything that may depend on the app's session cookies would break over the channel.
Static assets are where the bytes are.

## Host runtime

`node-datachannel` (libdatachannel bindings), 0.33.x, MPL-2.0. N-API prebuilds ship as optional
platform packages: macOS x64 and arm64, Linux x64 and arm64 (glibc and musl), Windows x64 and arm64.
N-API is ABI-stable, so the same `.node` loads in Node and Electron. MPL-2.0 is file level: it is
used unmodified, listed in `THIRD_PARTY_NOTICES.md`, and its source stays upstream.

The host loads it lazily behind a `PeerRuntime` port. If it cannot be loaded, the host never
announces p2p and every visitor uses the relay. This is what lets one code path cover the three
surfaces while they package a native addon on their own schedule:

- `npx feega`: the published manifest lists it as an optional dependency. Wired.
- Desktop: the embedded `npx` runs in Electron's Node, and N-API loads the same `.node` there, so
  nothing is rebuilt. `afterPack` stages `node-datachannel`, `detect-libc` and the one binary
  package of the arch being packed next to the bundled CLI (`Resources/npx/node_modules`), outside
  asar, so nothing needs unpacking. `scripts/p2p-addon.mjs` downloads the tarballs the root
  lockfile pins and refuses any whose integrity differs. Targets: macOS arm64 and x64, Windows and
  Linux x64 and arm64 (glibc). A signed build is still to be checked on each OS.
- VS Code extension: one VSIX per platform (`vsce package --target`), each carrying the binary
  package of its target in `dist/node_modules`, where the bundled host already resolves it. Targets:
  darwin, win32, linux and alpine, x64 and arm64. A universal VSIX without the addon stays
  published for every other platform (relay only). `scripts/package-vsix.mjs` builds them all and
  the release workflow publishes them with the same version as `npx` and the desktop app. Chosen
  over downloading the binary at first use: no network or extra host at activation, nothing to pin
  separately from the lockfile, works offline and behind proxies, and the marketplace picks the
  right file. The cost is about 9 MB per package.

The host stays the enforcer of what the Worker no longer sees. The relay's request guards
(`refusalOf`: blocked paths, viewers read only) move to `packages/share-protocol` and run on the
host for channel traffic, with per-peer body, message, stream and rate limits.

## Candidates and addresses

- STUN only (`stun.cloudflare.com`, set from the Worker so host and visitor agree). No TURN: the
  relay is the fallback and it already exists, is authenticated and bills nothing new. A TURN
  server adds a credential surface and a metered cost to cover the minority behind symmetric NAT,
  who are served anyway.
- The host drops `host` candidates from its answer, so its LAN addresses never leave the machine.
  Server reflexive candidates reveal the public IP to an admitted visitor. That cannot be avoided
  in a direct connection; `FEEGA_SHARE_P2P=0` turns p2p off. Visitors on the same NAT as the host
  may fail to connect and fall back.
- Visitor candidates are gathered only after authentication, and browsers already hide a
  visitor's LAN addresses behind mDNS names.

## Fallback

The attempt from offer to verified hello has a 4 s budget. On expiry or any error the bridge closes
the connection, posts `/__feega/p2p/report {outcome: fallback}` and does nothing else: the service
worker only intercepts while a bridge is ready, so the relay path is the default one and no
request is ever rerouted twice.

## Closing

The host closes a peer when: the visitor is kicked, the session is closed or stopped, the relay
socket drops (the host can no longer hear a revoke, so it hears none), the Durable Object sends
`PeerEnd` (session closed, expiry), or the grant `expMs` passes (the visitor token expiry or the
session expiry, whichever is first). The bridge also stops at `expMs`. A role change applies to the
peer at once.

## Telemetry

Anonymous counts through the existing `share_action` event: `share_p2p` when a channel is
verified, `share_fallback` when a visitor reports one. No ids, addresses or sizes.

## Threat model

| Threat | Answer |
|---|---|
| Someone without a token learns the host's addresses | Config and offer need the visitor cookie; the host gathers and answers only for an admitted visitor; host candidates are filtered |
| A visitor skips the relay's checks by going direct | The same admission runs before any offer reaches the host; the guards run again on the host |
| A visitor claims another identity or role | Identity is set from the Durable Object's `PeerOffer`; the visitor header a peer sends is overwritten |
| DTLS peer swapped by the network or a third party | `bindKey` proofs over both fingerprints; the key reaches only the host and the authenticated visitor |
| Replay of an offer or answer | `peerId` is random, single use, expires in 30 s; an answer counts once and only from the host socket |
| The host used as a proxy to the LAN | Targets are the editor and the shared app only; the request path must be one local path; the `Host` header is set by the host |
| Offer flood | Per-user offer bucket, cap on pending offers and on open peers, SDP size cap, channels without a hello die in 5 s |
| Access outlives revoke or expiry | See Closing; every case has a test |
| A hostile Worker | Out of scope, as for the relay today: it can already read everything. P2P only removes the traffic from it |
| App cookies lost over the channel | Cookie-dependent request classes never use it |

## Not decided here

Remote desktop style input, media tracks, and a TURN fallback. Each would be its own decision.
