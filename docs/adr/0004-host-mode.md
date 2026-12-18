# 0004 Host mode: an always-on dev center the editor connects to

## Status

Proposed, 2026-12-18. Direction approved by the owner; details below are open to review. Plan and tickets: `docs/specs/host-mode-plan.md`.

## Context

Today the editor and the work it drives run on the same machine: the extension or the desktop app starts the dev server, the agents and the worktrees next to the window. Three limits follow.

- A Chromebook, a tablet or a phone cannot run a dev server, so it cannot design in a codebase.
- Agents die when the laptop sleeps or the window closes.
- The only paid machine is Feega Cloud, a sandbox rented per session (`src/lib/server/cloud-sandbox/`), which is a second product with its own code path.

Already built and reused here:

- The relay (`relay/`) authorizes a visitor, signals WebRTC and carries traffic as a fallback; frames live in `packages/share-protocol` (ADR 0003).
- The host is the single writer; guests edit through it with presence, roles and soft locks (ADR 0001).
- A workspace has N projects, each with its own dev server, parked when idle (ADR 0002).
- `npx feega` and the desktop app already run the host process (`inspect/src/host/`).

## Decision

**A host is a share session that never ends and whose only guest is its owner.**

`npx feega host` runs the existing host process headless on a machine the user owns. The owner opens it from `oh.feega.app` in any browser, or from the desktop app. The host does the heavy work: apps, dev servers, agents, worktrees. The client renders the editor and sends edits.

Business model: the same software runs on the user's hardware for free, or on our machines as paid Feega Cloud. We sell machine power, not features. A Cloud host registers in the account exactly like a self-run one.

### Pairing and account

- `npx feega host` signs in with the device flow already used by the editor (`/cli/callback`), shows a short code in the terminal, and the user confirms it on `oh.feega.app/app/hosts`. The host generates an ed25519 key pair; only the public key is stored.
- New table `hosts` (new migration, old ones stay immutable): `id`, `org_id`, `owner_user_id`, `name`, `kind` (`own` or `cloud`), `public_key`, `platform`, `version`, `last_seen_at`, `revoked_at`. RLS with `auth_org_ids()`; service-role uses declared in `service-role-uses.ts`. Types generated, not written.
- The account page lists a user's hosts with state (online, offline, version) and a revoke button. A host appears in the editor's host picker only for its owner.
- Free stays free: pairing needs a sign-in, not a plan. Sign-in remains optional for the local editor.

### Transport

Reuse ADR 0003 as is: the relay is the control plane (authorize, signal, fallback), a WebRTC data channel is the fast path.

- The host holds one outbound WebSocket to the relay, opened with a token signed by its key. No inbound port, no port forwarding, no tunnel software.
- The relay's per-session Durable Object becomes per-host. The client's admission is the Worker's, as today: Supabase session, then `hosts.owner_user_id = user`, not revoked.
- 0003 keeps the editor channel and documents on the relay because the visitor is an untrusted browser on a foreign origin. Here the client is the owner's editor on `oh.feega.app`, and the editor protocol (the messages the extension webview and the host already exchange) is plain frames. Decision: in host mode the data channel carries the editor protocol too, with the same `PeerHello` pin. The relay stays the fallback. The preview iframe keeps the 0003 path (service worker on the host origin, static GETs over the channel, the rest on the relay).
- Always-on hosts behind symmetric NAT will use the relay for everything. ADR 0003 rejected TURN; revisit with relay fallback numbers from the end-to-end ticket before adding it. Fallback traffic needs a monthly quota per host.
- Protocol version in the first frame. The web client ships continuously and a host updates when the user runs `npx`, so the client supports the current and the previous two protocol versions and tells the user to update a host that is older.

### Many clients at once

The host is the single writer (ADR 0001). A client is a guest with role `owner`.

- State splits in two. Host-wide: workspace, projects, running dev servers, agent runs, change history. Per client: selection, viewport, open panels, cursor. The first is shared and survives; the second dies with the client.
- Every client sees presence and the soft locks of ADR 0001. Edits go through the host queue in arrival order.
- Phone and laptop can attach together. Both receive the same event stream; neither is primary.

### Sessions survive disconnects

- Nothing the host does depends on a client being attached. Agent runs, dev servers and the change history belong to the host process, not to a socket.
- The host keeps a bounded event log per session (sequence numbers, last 10 minutes or 5 MB, whichever is smaller) and a state snapshot. A client reattaches with its last sequence: it gets the missed events, or the snapshot when the log no longer covers the gap.
- A host restart keeps agent run records and worktrees on disk. A run whose agent CLI cannot resume is marked `Interrupted` and shown as such; it is never silently restarted.
- When the host's relay socket drops, clients see "host offline" with the last snapshot, read only (ADR 0001). The host reconnects with backoff; running work continues.

### Coexistence with the user's own tmux and Claude Code

The host is a guest in the user's repos. It must be safe to run next to a terminal the user is already using.

- **Worktrees.** Agent runs never use the user's checkout. Each run gets its own worktree under `~/.feega/worktrees/<repo>/<run>` (the existing `git-worktrees.ts`), on a branch named `feega/<run>`. Feega only removes worktrees it created, recorded in its own manifest.
- **Visual edits to the checkout.** A visual edit writes to the checkout the user opened. The write carries the hash of the file as it was read; if the file changed on disk since, the host re-reads and re-applies the edit to the new content, and reports a conflict when it no longer applies. The user's editor wins over a stale edit.
- **Branch switches.** The host never runs `checkout` or `switch` in the user's checkout. It watches `HEAD`: when a foreign process switches branch, the host re-resolves the source map, reloads the preview and tells the clients. Other branches are reached through worktrees.
- **Dirty state.** Before an agent run starts from a branch, the base is a commit, not the working tree; the user's uncommitted changes are never read, stashed or reset (`git stash` is banned in this repo).
- **Dev servers.** If the project's dev port already answers, the host attaches to it instead of starting a second one. Feega starts only on a free port it picked.
- **Processes.** The host signals only PIDs it spawned. It never matches processes by name.
- **Locks.** One `.feega/host.lock` per workspace so two hosts do not drive the same folder; a second `npx feega host` refuses with the first one's name.
- **Terminal.** Agent runs are pty children of the host. Attaching a terminal to a run (a tmux-compatible view) is not in v1; see Not decided.

### Security

Remote access to a machine that runs code is remote code execution if the account falls. The design assumes that.

| Threat | Answer |
|---|---|
| Someone else opens my host | Admission needs the owner's session and `hosts.owner_user_id`. The host checks the owner id the relay stamps on every offer (0003: identity comes from the Durable Object, never from the client) and drops any other |
| Stolen account password or session | Remote access is off until the owner turns it on at pairing. A browser or desktop seen for the first time needs approval from the terminal or from an already trusted client. Trusted devices are listed and revocable |
| Revocation | Revoke on the account page or `npx feega host revoke`. The relay closes the host's room and every client socket at once and rejects the host's key. Client tokens live 10 minutes. A host that loses the relay closes its data channels (0003, Closing) |
| Host as a door into the LAN or the disk | No shell and no raw filesystem API in v1. The protocol exposes editor operations, agent runs and dev servers of the workspace roots listed in `~/.feega/host.json`. Paths are checked against those roots |
| Inbound attack surface | None: outbound connection only |
| Hostile relay | Same stance as 0003: it can read relayed traffic. The data channel is pinned with DTLS fingerprints, so a direct connection is not readable by the relay |
| Forgotten host with a valid key | `last_seen_at` shown on the account page; a host unseen for 30 days is revoked by the server and must be paired again |
| Audit | The host logs pairing, new device approvals, agent runs and revokes locally; the account page shows the same events |

### Resource limits

- Local host: `~/.feega/host.json` caps concurrent agent runs (default 2), running dev servers (default 3, idle ones parked then stopped, ADR 0002 phase 5) and a memory budget; agents run at lower CPU priority than the user's foreground work. At the cap, a new run queues and the client shows why.
- Cloud host: the VM size is the cap. Plans are sizes (the reference is 2 vCPU, 4 GB), enforced by the VM or container, not by trust in the host process. Idle suspend and a daily and monthly spend cap carry over from the existing sandbox ledger.
- The host reports usage to the account only for Cloud hosts (billing). A self-run host sends heartbeat and version, nothing else.

### How the desktop app picks local or remote

- The renderer talks to one `HostConnection` port with two adapters: `Local` (today's embedded process, loopback) and `Remote` (relay and data channel). The UI above the port does not know which one it has.
- The window title bar has a host picker: "This Mac" first, then the account's hosts with their state. The choice is stored per workspace on the machine and restored at launch. First launch and users without hosts see no picker.
- A remote host that is offline is shown as offline. The app never falls back to the local host by itself, because the user would edit a different checkout without noticing.
- Signed out, the desktop app is local only, as today.

### Cloud is the same host

Feega Cloud hosts run `npx feega host` on our machines, paired to the owner's account by a server-side flow. The sandbox provider port (`cloud-sandbox/provider.ts`) becomes the host provisioner: create machine, start host, stop on idle, resume. `docs/research/sandbox-providers-2026-12.md` prices the options. Today's Cloud session (a browser VM or a Vercel sandbox driven from the page) is a separate runtime and is not replaced by this ADR; Cloud hosts are a third runtime that arrives when tickets 1 to 6 are done.

## Consequences

- One protocol, one host process, three places it can run: the user's laptop, the user's always-on machine, our machine.
- Pairing adds a registry (`hosts`) and an admission rule to the relay; everything else is reuse.
- The always-on host is a long-lived credentialed process on the user's machine. Revocation, approval of new devices and the root allow-list are not optional features.
- ADR 0001 says the owner of a share needs a Cloud plan. Host mode must not: the owner of a host is not on a plan. Share links created from a host keep the 0001 rule.
- Relay fallback traffic for dev servers has real cost; quotas ship with the first version.
- The web editor at `oh.feega.app/app/hosts/<id>` is a new surface: it is the remote editor of ADR 0001 with the owner role, served for a permanent host.

## Not decided here

- A tmux-compatible terminal view of agent runs.
- Wake on LAN, power management and "host asleep" handling on laptops.
- Organisation hosts shared by a team (this ADR is owner only; hosts and integrations are team level elsewhere, so the schema carries `org_id` and `owner_user_id` separately).
- TURN.
- Price of Cloud hosts. The research page gives cost per session-month; price is a separate decision.
