# Feega Cloud remote sandboxes: technical plan (v2)

Status: draft v2, 2026-12-05. Not implemented. The plan body below was written before phase 0; measured results are in the last section, "Phase 0 results", and win over any conflicting claim above. Every claim is grounded in a cited file, a cited Vercel doc page, a finding the coordinator confirmed from four independent reviews, or marked **UNVERIFIED**. Paths that exist only on a branch carry the branch name: `feat/cloud-robustness` (preflight, boot classification, `docs/cloud-repo-matrix.md`, which is also a v1-era file on that line of work), `feat/mcp-live-session` (MCP tools).

## Changes from v1

1. **Collaboration is the priority and rides the existing relay.** The sandbox host dials OUT to `relay.feega.link/host` with a server-minted host token for an existing share session. No public editor port, no token gate on the editor, no bind-address or remote-origin change. The relay does not change. This removes v1's whole "exposed ports, Safari cookies on the sandbox origin, per-sandbox key" design (v1 section 1.4) and reviewer blockers on `editorServer` having no per-connection identity.
2. **Members join automatically**; guests keep Live links with today's roles (section 3).
3. **Cost-last runtime order**: existing session, then browser VM, then sandbox (section 4). Sandbox only for a phone with a heavy project or a repo that cannot boot in the VM.
4. **Tighter cost posture**: 1 vCPU / 2 GB only, no auto scale-up, 5-minute idle window, `MAX_SESSION` 4 h, one sandbox and one snapshot per project, delete after 7 days idle, deny-by-default network from day 1, a separate Vercel team with a hard budget and a kill switch, per-org rolling daily and monthly caps tied to paid seats, no use of `CLOUD_ORG_IDS` as a flag.
5. **Ledger redesigned** to be correct on the normal stop path (reaper books cost from provider data, unknown values at worst case, caps include running sessions and snapshots).
6. **Lease is an atomic compare-and-swap**, the warning is derived from the DB deadline, not from the webhook.
7. **Re-attach on resume** keeps the same share session id and is idempotent in the service layer, not in `onResume`.
8. **MCP writes go through the host's edit pipeline** over the relay `/ask`, with a new atomic `AskKind.EditFile`; MCP never wakes a sandbox.
9. **Cost table redone** with three profiles (14 h, 40 h, 80 h) and margins at EUR 15 and EUR 12 per seat.
10. **Corrections from code reading** (section 11): `page-bridge.ts` and `embedder.ts` origin checks, panel CSP, `devProxy` origins, the `Finding` type has no code, `EVENTS` is a fixed list, `git init` gives no Changes, pnpm/catalog rows dropped, `vm_failed` has no data source.
11. **Vercel facts corrected** (section 5.1): auto-resume on every SDK call but `stop()`/`update()`, `getOrCreate` ignores params on an existing sandbox, `update()` has no `env`, the saved network policy holds the GitHub token, Spend Management does not pause sandboxes, OIDC is project-bound, `credentials: { npm: true }` injects OUR token, region and snapshot binding.
12. **New section "Sleep and resume UX"** (section 7) and only the phase 1 migration is written (section 8).

## 0. Decisions (binding, from the user)

| # | Decision |
|---|---|
| U1 | Real-time collaboration first. Sandbox host joins the existing relay as a normal host peer. Server keeps `share_sessions.last_seen_at` fresh. Roles, `gate.ts`, `view-filter.ts`, kick, `MAX_VISITORS`, Live links unchanged. |
| U2 | Org members clicking a project in `/app` join that project's relay session automatically as editor, with their account. Existing session anywhere wins. A sleeping sandbox is woken by a member with an active plan. If none exists, open a sandbox (or a browser VM for light projects) and become host. Guests enter via Live links as today. |
| U3 | Spend as little as possible. Order: existing session, browser VM, sandbox. 1 vCPU / 2 GB, no auto scale-up in phase 1. Idle 5 min. One sandbox and one snapshot per project, deleted after 7 days idle. Install once, then resume. Deny-by-default network. Separate Vercel team, low hard cap, kill switch. Per-org caps tied to seats (EUR 15 per editor per month, EUR 12 billed annually), daily plus monthly, rolling, UTC. One week on our own org measuring real `activeCpu` before any customer. |
| U4 | Sleep, stop, restart and resume must feel ultra smooth (section 7). |

## 1. What exists today (traced in code)

- **Browser VM Cloud.** `src/lib/cloud/client/app.ts` `open()`: tarball from `/api/cloud/repo` (`repo()` in `src/lib/server/cloud-vm/api.ts`, server-side `call.hub.tarball`, GitHub token never in the browser: `grant-cookie.ts`, `github_connections`), Vivari VM, install, `startFeega` runs `node /feega/cli.cjs APP_DIR --port --no-open` with `FEEGA_VM_PREVIEW`, `FEEGA_CLOUD_*`. `hostModeOf` in `npx/src/vm.ts` switches on `FEEGA_VM_PREVIEW` (`HostMode.BrowserVm`).
- **Cloud room.** Supabase Realtime private channel (`src/lib/cloud/client/room.ts`, `/api/cloud/room`, `roomGate`, `cloud_room_members`). File writes travel as broadcasts (`shareWrites`, `takeWrite`, `writesLedger`); the PC relay is `RoomRole.Computer` (`npx/src/connect/*`).
- **The relay (what we reuse).** `relay/src/index.ts` routes `host` (WebSocket upgrade, token with role `host`), `ask` (POST, token with role `agent` and `ask` kind), `auth` and visitor. `Session` DO (`relay/src/session.ts`): `acceptHost` replaces a previous host connection (`CloseCode.Replaced`), refuses a closed session (410), keeps roles, kicks, `MAX_VISITORS = 10`, closes after `IDLE_MS = 30 min` of emptiness (`relay/src/limits.ts`). Host side: `inspect/src/host/share/*` (`share-host.ts` with `RELAY_URL = wss://relay.feega.link/host`, `gate.ts` access table, `view-filter.ts`, `remote-editor.ts`, `host-answers.ts`, `snapshot.ts`). Server side: `src/lib/server/cloud/sessions.ts` (`startSession`, `heartbeat`, `closeSession`, `createVersion`, `SESSION_MAX_MS` 12 h), `share_sessions.last_seen_at` (migration `20261203130000_share_last_seen.sql`). `heartbeat()` requires `host_user_id === hostId`, so a server-owned touch needs a new function without that check.
- **Tokens.** `Claims = { sid, role, sub, org, exp, name?, avatar?, guest?, ask? }` in `packages/share-protocol/src/token.ts`; roles include `agent`; `sid` must pass `isSid` (`sid.ts`); server signing in `src/lib/server/cloud/token.ts` (`signToken`, `verifyToken`); guests are `guest:<uuid>`.
- **ADR 0001** (`docs/adr/0001-realtime-collaboration.md`): the owner's files are the single source of truth, no CRDT, a guest edit travels as the existing edit message to the host's one queue; "host offline" on `/s/<id>` shows the last snapshot read-only. v2 amends it with: the host may be a sandbox, and the host process may be asleep with the same session id (section 3.5).
- **Edit journal.** `fileEdits(root, choice, saved?, settle)` in `inspect/src/host/file-edits.ts` keeps the undo journal; `session.ts:285` does `platform.store(Stored.History, edits.snapshot())`. Where `platform.store` writes in `nodePlatform` (home directory or project) and so whether it lands in the sandbox snapshot is UNVERIFIED (spike). If it does not persist, undo history is lost on stop and **Changes must come from a git diff** against the baseline; v2 states that explicitly (M9).
- **MCP** (`feat/mcp-live-session`): `src/lib/server/mcp/tools.ts` `read_file`, `edit_file`, `open_project`, `selection`, `changes`, `screenshot`; `placesOf` (`places.ts`) lists `Surface.Relay` places only when `last_seen_at` is fresh (`isFresh` in `src/lib/cloud/links.ts`) and `Surface.Cloud` when the browser presence is fresh; `relayAsker` (`relay-ask.ts`) signs an `agent` token and POSTs `/ask`.
- **Selection inputs.** `budgetOf`/`browserBudget` (`src/lib/cloud/client/memory-budget.ts`), `layoutOf` (`phone.ts`, `PHONE_MAX_PX = 600`), crash trail (`crash-trail.ts`, `takeStaleTrail`, `entryFor`), `preflightOf` (`feat/cloud-robustness`, `src/lib/cloud/client/preflight.ts`).

## 2. Architecture

```
 member click in /app ─▶ POST /api/cloud/sandbox/open ──▶ service (CAS state, plan, caps) ──▶ provider port ──▶ Vercel Sandbox
                                    │                                                                           │ node cli.cjs (host)
                                    │ share sid + visitor token (editor)                                        │  dials OUT
                                    ▼                                                                           ▼
        /s/<sid> shell on oh.feega.app ── iframe ──▶ <sid> relay visitor URL ◀────────── wss relay.feega.link/host (host token)
        (poll status, warning dialog, Stay, Wake)           │  roles, gate.ts, kick, MAX_VISITORS                  
                                                            ▼
                                     guests via Live link, same relay, same roles
 server: lease (CAS extend) ── touch share_sessions.last_seen_at ── reaper/ledger ── webhooks (created, expiring, stopped)
 MCP:    relay /ask with agent token (read_file, edit_file, EditFile, selection, changes, screenshot); never wakes
```

New modules (names under 30 characters): client `runtime.ts` (selection table, pure), `sandbox-runtime.ts`; server `src/lib/server/cloud-sandbox/` with `provider.ts` (port), `vercel-provider.ts`, `service.ts` (open, wake, stop, idempotent re-attach), `lease.ts` (pure: CAS math, budget, caps), `ledger-db.ts`, `cost.ts` (pure), `policy.ts` (network policy table), `facts.ts`; routes `src/routes/api/cloud/sandbox/{open,status,activity,stay,stop,prewarm,facts}`, `src/routes/api/webhooks/vercel-sandbox`, `src/routes/api/v1/cloud/sandbox/{reap,stop-all}`. Auth follows `cloudRoute` (`src/lib/server/cloud-vm/call.ts`).

The provider port has one implementation. Per `CLAUDE.md` that needs a real benefit today: tests run against a fake and spend nothing, and the kill switch must work even if the SDK shape changes. Fly Sprites is not a reason.

### 2.1 Host in the sandbox

The same `cli.cjs` runs (`MIN_NODE_MAJOR = 20`, `npx/src/node-version.ts`). Because the host dials out, no inbound port is needed for collaboration. What the host needs:

- **Share-attach mode.** Env `FEEGA_SHARE_SID` and `FEEGA_SHARE_HOST_TOKEN` (and `FEEGA_RELAY_URL`, default `RELAY_URL`). The host skips `startSession` (the web API call that needs a user account, `cloudShare`/`shareHost` in `npx/src/cli.ts`, `share-port-factory.ts`) and connects the relay socket with the given token. `acceptHost` supports a replacing host connection, so a re-attach after resume simply replaces the dead socket.
- **Host token.** `signToken({ sid, role: 'host', sub: host_user_id, org, exp }, secret)` from `src/lib/server/cloud/token.ts`; `exp` no later than the session's `MAX_SESSION` end (4 h). It lives in the process env, readable by user code; its worth is limited to hosting that one session until `exp`. No Supabase JWT, no GitHub token, no `FEEGA_CLOUD_SECRET` enters the sandbox.
- **Loopback only.** The editor server keeps `127.0.0.1` (`editorServer`, `inspect/src/host/editor-server.ts`) and uses `SocketOrigin.Tunneled`, which already allows relay-tunneled `Origin` values. Nothing is exposed with `ports`.
- **Host mode.** `HostMode.Sandbox` (in `npx/src/vm.ts`) only to switch behaviours that must differ from local: no VM preview URL rewrite, hide the Git panel (git has no remote credentials, 6.3), flush endpoint, sleep manifest. Wiring becomes `Record<HostMode, EditorWiring>`, not another `if`.

### 2.2 Member shell

Members land on `/s/[id]` (the existing viewer shell, `src/routes/s/`), which carries the status poll, the warning dialog, the Wake and Stay buttons. This is the one place that shows sandbox state (M3). Whether the Cloud shell with its parent bridge (`CloudState`, `Peers`, `AgentAsk`, `ClientPreview`, `embedderOf` in `inspect/src/webview/embedder.ts`, which requires a same-origin parent) is needed in sandbox mode is decided in phase 0. If it is, a declared embedder origin (`FEEGA_EMBEDDER_ORIGIN`) with an `event.origin` check is required (B2). For `page-bridge.ts` (`LOCAL_ORIGIN` or own origin only): when the preview is served through the relay under the same origin as the editor, the check passes unchanged; if the preview is on another origin, accept `new URL(frame().src).origin`. Which case applies is UNVERIFIED (spike S2).

### 2.3 Where Save and PR work

Save and PR use `pull()` in `cloud-vm/api.ts` unchanged: the server reads changed files from the sandbox through the host, never with the provider's `writeFiles`/`readFile` on a stopped sandbox (those auto-resume, 5.1). The PR carries `base_sha` (6.2).

## 3. Collaboration and MCP

### 3.1 Join flow

1. Member clicks a project card in `/app`. Client calls `POST /api/cloud/sandbox/open { project }`. The route resolves `org_id` from `team_projects` (never from the request), checks membership and `planOf`.
2. Service looks for an existing session in this order (zero cost first): a fresh `share_sessions` row for the project (any host: PC, browser VM, sandbox: `last_seen_at` fresh per `isFresh`), else a running sandbox row, else a sleeping sandbox row, else nothing.
3. Existing live session: return a visitor token (role `editor`, `sub` the member, `org`) and the visitor URL; the shell iframes it. No cost.
4. Sleeping sandbox: member with active plan and cap headroom gets "Wake" (or it wakes automatically on click per U2); same sid, new host token (3.5).
5. Nothing exists: runtime selection (section 4). Browser VM path becomes host through the existing Cloud page; a sandbox path creates the share session (`startSession` on behalf of the member as `host_user_id`) and the sandbox.

External guests keep Live links: `/s/<sid>` resolves via oh.feega.app (M7): members see a Wake button; guests see the last snapshot or "host offline"; **anonymous visits never wake a sandbox**.

### 3.2 Who extends life (B3, R5)

Only **org members with edit rights** extend the lease and see Stay. Keep-alive counts only real input events in our editor frame (edit, selection, navigation in the editor) from those members, reported by their own `/s/<sid>` shell with their session; the preview bridge, guests, viewers and MCP do not extend. Guests, viewers and MCP count only while a member is active (they ride a lease a member keeps open) and never wake a sandbox. Guests get a read-only warning ("ask the host"). AI chat in sandbox mode needs an account and is excluded from activity. `stay` is rejected unless state is `running` or `warning`.

### 3.3 Server-owned heartbeat (B2)

The sandbox has no JWT, so nothing in it can heartbeat. The server's status/lease loop (each member poll and the reaper) calls a new `touchSession(db, session, now)` in `sessions.ts` (updates `last_seen_at` without the host check of `heartbeat()`). Consequences: `placesOf` keeps the relay place alive, so MCP still sees the session; when the server stops the sandbox it also stops touching, and `last_seen_at` goes stale on its own. Authority is the Feega DB (M8): on stop the service first closes or parks the relay session (3.5), then the sandbox.

### 3.4 MCP

- Writes go through the host's edit pipeline (M5, M6): `edit_file` becomes a `relayAsker` call (`/ask` with an `agent` token) with a new `AskKind.EditFile { path, old_text, new_text }` applied atomically on the host (new entry in `packages/share-protocol/src/ask.ts` and `isAskKind`, `hostAnswers` in `inspect/src/host/share/host-answers.ts`, and the `ask` rules in `gate.ts`). `read_file` is `AskKind.ReadFile` on the same path. Never `writeFiles`/`readFile` from the provider.
- During the warning window every MCP tool result includes "sandbox stops in N s"; MCP is never a Stay (M3).
- On a stopped sandbox `edit_file` keeps its present GitHub-commit fallback (`RepoPort.edit`) with a clear message ("the sandbox is asleep; committed to the branch"), and never wakes it (M4). On the next resume `base_sha` vs branch head decides (6.2).
- `ask.ts` on this branch has only `Selection`, `Changes`, `Screenshot`; the read/edit-file kinds are on `feat/mcp-live-session` (UNVERIFIED which names).

### 3.5 Re-attach on resume (B4)

Keep the same share session id across stop and resume. On resume the service (not an SDK `onResume` callback, which runs only in the process that made the call) executes an **idempotent `ensure_running`**: resume via provider, refresh network policy (5.1), restart host and dev server as detached commands if not already running (check by a pid file/ports probe over a short command), reissue the host token for the same sid, host dials out, `acceptHost` replaces the old socket. State changes are CAS (4.2) so two concurrent wakes converge on one.

Required tests: "Live link stays valid across stop and resume"; "edit, stop, resume, Changes lists the edit, revert works" (this one decides M9: if the journal did not persist, Changes come from `git diff` and revert from `git checkout`, and undo history is lost on stop, which the UI must state).

Risk: the relay DO may close a session that stayed empty for `IDLE_MS` (30 min, `deadlineOf`); whether `markPresence`/emptiness includes a host-less period and sets `Key.Closed` (which makes `acceptHost` answer 410) is UNVERIFIED. Spike S5 checks it. Fallback without changing the relay: on 410 the service mints a new sid, records `successor_sid` on the project row, and `/s/<old>` redirects to it.

## 4. Runtime selection

One ordered table in `src/lib/cloud/client/runtime.ts`, written against codes. Facts that do not exist today:

- **`Finding` has no code.** `Finding = { level, message }` in `preflight.ts` (`feat/cloud-robustness`). Add `code: FindingCode` (`DbDriver`, `NativeModule`, `Bun`, `WasmBinding`, `DenoDownload`, `Puppeteer`, ...) and write the table against codes. pnpm lockfiles, `catalog:` and `workspace:` are handled in the VM on that branch, so v1's pnpm/catalog rows are gone.
- **No work before the decision.** `vms.warm()` and `prefetch()` in `app.ts` run before any runtime choice and the tarball downloads in the tab. Gate both behind the decision. Repo size and preflight come server-side from `POST /api/cloud/sandbox/facts` (reuses `hub.tarball` or a HEAD plus size; resolves the org from `team_projects`; returns repo bytes, asset bytes, finding codes, plan, caps left). The iPhone never downloads 87 MB to learn it should not.

| # | Condition | Result | Cost |
|---|---|---|---|
| 1 | An existing session for the project (relay to a PC, a colleague, a browser VM, a running sandbox) | join it | zero |
| 2 | Flag off, provider unhealthy, kill switch on, or caller has no plan or no cap headroom | `BrowserVm`, or `NeedsPlan` when the project cannot boot there | zero |
| 3 | Device and project allow the VM: not `Budget.Tight`, no hard finding code, repo under `HEAVY_REPO_BYTES`, no stale crash trail | `BrowserVm` | zero |
| 4 | `layout = Phone` or `Budget.Tight` with `repoBytes` or `assetBytes` over the heavy thresholds (traidue.com is 87 MB, 70 MB images: `LESSONS.md`) | `Sandbox` | paid |
| 5 | A hard finding code (`DbDriver`, `NativeModule` with no VM seed, `WasmBinding`, `DenoDownload`, `Bun`, `Puppeteer`) | `Sandbox` | paid |
| 6 | Stale crash trail for this repo (`takeStaleTrail`) | `Sandbox` | paid |
| 7 | otherwise | `BrowserVm` | zero |

`vm_failed` is not a row (M2): `/api/cloud/boot-failure` only logs, there is no data source. Adding a table to record boot failures per repo hash would make it possible later. The thresholds (`HEAVY_REPO_BYTES`, `HEAVY_ASSET_BYTES`) are calibrated with `MEMORY=1 node scripts/cloud-matrix.mjs` (`LESSONS.md`) in phase 0. A phone with a light repo stays on the VM (row 3 and 4 together), which departs from the earlier product wording and is the cost-last rule.

"Pro" has no code name; the paid states are `PlanState.TeamPaid` (seats above 0) and `PlanState.Bypass` in `src/lib/server/cloud/plan.ts`. **Bypass must not grant the sandbox** and `CLOUD_ORG_IDS` is not the feature flag (it is billing bypass): add `CloudAction.UseSandbox` to `PLAN_RULES` with `Bypass` mapped to `Nobody` until an explicit env allow-list (`SANDBOX_ORG_IDS`) names our own org for week 1. `planOf` is cached 5 minutes and fails closed.

## 5. Lifecycle

### 5.1 Vercel API facts that shape it

Verified from the docs read ([overview](https://vercel.com/docs/sandbox), [pricing](https://vercel.com/docs/sandbox/pricing), [SDK reference](https://vercel.com/docs/sandbox/sdk-reference), [persistence](https://vercel.com/docs/sandbox/concepts/persistent-sandboxes), [firewall](https://vercel.com/docs/sandbox/concepts/firewall), [lifecycle webhooks](https://vercel.com/docs/sandbox/lifecycle-webhooks), [auth](https://vercel.com/docs/sandbox/concepts/authentication), [security](https://vercel.com/docs/sandbox/concepts/security)) or confirmed by the coordinator's reviews:

- **Auto-resume.** Every SDK call except `stop()` and `update()` auto-resumes a stopped sandbox (persistence page). So the provider port first reads status (`Sandbox.get({ name, resume: false })`) before any `extendTimeout`, `runCommand`, read or write, and never probes a non-running sandbox. A mistaken `extendTimeout` on a stopped sandbox would silently bill.
- **`getOrCreate` ignores creation params for an existing sandbox**; use `sandbox.update()`. `update()` has no `env`: pass `env` per `runCommand`.
- **Network policy.** The saved policy contains the GitHub token header (5.2). On every resume call `update({ networkPolicy })` with a fresh token; keep the original policy ourselves because readback is sanitized (firewall page).
- **Spend Management** only pauses production deployments, not sandboxes. v2 uses a separate team with a budget and a `budget.reached` webhook (HMAC) calling `stop-all` (5.7). The webhook payload and signature scheme are UNVERIFIED.
- **OIDC tokens are bound to one project.** A dedicated project or team needs an access token plus `teamId` plus `projectId` (auth page).
- **`credentials: { npm: true }` injects OUR npm token.** Never for customer code. Private registries use per-domain `transform` rules with the customer's token.
- **Region** is fixed at first create; snapshots are region-bound (`snapshot_region_mismatch`).
- **Image.** Use the Node 24 managed image (`vcr.vercel.com/vercel/sandbox/node:24`) or enable `corepack` in bootstrap; do not assume pnpm or yarn on `universal`.
- **Snapshots on timeout stop: confirmed.** `sandbox.session.expiring` confirmed, default lead 60 s; `expiryNotificationLeadTime` is an SDK create/update field.
- **Ports.** `update({ ports })` replaces the list at any time; not needed in v2 (host dials out).
- **Limits (Pro).** 10,000 concurrent, 24 h max session, 15 ports, 64 GB disk; vCPU allocation starts at 150 per minute (bursts are throttled); control plane 10,000 requests per minute.
- **Data transfer.** Billable: exposed-port traffic both ways and sandbox egress; downloads are free. The host's relay traffic is egress; allowance and overage rate on this team are UNVERIFIED.
- **Billing API.** `GET /v1/billing/charges` exists (FOCUS format); granularity unknown, so the ledger never depends on it for enforcement.
- **Active CPU** is a utilization integral over the vCPUs, not wall time (pricing page): calibrate with `activeCpuDurationMs`.
- **Webhooks** `sandbox.session.started|expiring|stopped` need a Pro team and manual setup; may repeat, arrive late or out of order.

### 5.2 Create, clone, install

`POST /api/cloud/sandbox/open` is **idempotent** (R9): a compare-and-swap `update ... set state='creating' where project_id=$1 and state in ('stopped','failed','deleted' or absent)` (insert on conflict do nothing) claims the right to bootstrap; a loser returns the current row. Installs per project per day are capped. Each open and resume counts toward a per-user rate limit.

Bootstrap is one **detached command inside the sandbox**; the shell polls `status`, which streams `Command.logs()` into a small status line.

1. Create with `networkPolicy` **open egress, same as a developer machine** (decision of 2026-12-06, supersedes deny-by-default): `allow: { '*': [] }` plus a credentials-brokering `transform` header on `api.github.com` and `codeload.github.com` only, and `subnets.deny` for the IPv4 private, link-local (metadata 169.254.169.254) and loopback ranges (`DENIED_RANGES` in `policy.ts`, the one table next to the brokered hosts). Reason: real apps call their own external APIs at dev time (Supabase, Firebase, Stripe, CMSes, their backend) and a host allowlist made `sveltejs/realworld` answer 500 "fetch failed" in the sandbox while it works locally; parity with local is the requirement. Abuse is bounded by the idle stop (5 min), `MAX_SESSION_MS` (4 h), the spend caps and `SANDBOX_KILL`, not by the network. The `*` entry lets domain-less (raw IP) traffic through too, which is intended here; the denied CIDRs still win over it. IPv6 CIDRs (`::1`, `fc00::/7`, `fe80::/10`) are rejected by the API with 400 "Invalid CIDR", so IPv6 private ranges cannot be denied. The GitHub token is attached by the proxy only on the two brokered hosts, never in the sandbox env.
2. Tarball: `curl -L -H ... https://api.github.com/repos/<repo>/tarball/<sha> | tar xz --strip-components=1` (the brokered header, no token in env). `base_sha` is the resolved commit from `hub.headOf` (`cloud-vm/github.ts`).
3. `git init` baseline and `git remote add origin https://github.com/<owner>/<repo>.git` with no credentials. The remote exists so `projectFactsOf` (reads the git remote) fills the telemetry repo fields (M7). **git gives no Changes or revert**: that is the `fileEdits` journal. So the Git panel is hidden in sandbox mode.
4. Install by lockfile (`npm ci`, others via `corepack`), once. Record `lock_hash` and `base_sha`.
5. Start the host in share-attach mode (2.1) as a detached command, then the dev server through the host as usual.

Private npm packages, submodules: out of phase 1. Region fixed at first create; the image is the Node 24 managed one.

### 5.3 Install once, resume from the snapshot

One sandbox and one snapshot **per project** (not per branch): a branch switch is `git checkout` from the host. Persistent default (`persistent: true`, `keepLastSnapshots: { count: 1, deleteEvicted: true }`); stop snapshots the filesystem (including timeout stops, confirmed). Processes do not survive; `ensure_running` (3.5) restarts them. If `lock_hash` changed, install again; same hash, skip.

### 5.4 Idle, lease, warning, stop

- **Window** `IDLE_WINDOW_MS = 5 min` after the last member input. `MAX_SESSION_MS = 4 h`; a resume after `MAX_SESSION` needs a human click.
- **Lease as compare-and-swap** (M1, R6). Dead-man's switch: the sandbox is created with a short `timeout` and the platform stops it at the deadline if we do nothing. On a member activity post, in one SQL statement: `update cloud_sandboxes set deadline_at = $new, last_activity_at = now() where id = $1 and state = 'running' and deadline_at = $read returning ...`; only on success call `extendTimeout(delta)`, then write the SDK-reported deadline back. A concurrent writer or a non-`running` row makes the update match nothing, so a stale writer cannot extend a stopping sandbox. Batched: extend only when remaining is under `EXTEND_SLACK_MS`.
- **Warning derived from the DB** (M2). The status poll computes `warnAt = deadline_at - 60 s`. The `expiring` webhook is advisory: ignore one whose `expiresAt` is earlier than our `deadline_at` (stale after an extension). Members see the dialog on `/s/<sid>`; Stay is a member activity of kind `stay`.
- **During the warning window** the service asks the host (via a short provider command to a loopback flush endpoint, new) to snapshot and flush: write the sleep manifest (7.2) and the journal, so the platform stop captures a consistent filesystem.
- **Stop**: normally the platform timeout. Our `stop()` is for explicit stop, budget or cap hit, abuse, kill switch, and the reaper. State goes `running -> warning -> stopping -> stopped` by CAS; stopping first parks the relay session (3.5) and stops touching it, then stops the sandbox.

### 5.5 Reaper and ledger (R1, the largest risk)

The normal stop path is the one our own code never sees (the platform stops it). v1's ledger was blind to it. v2:

- A **ledger row per session** (`cloud_sandbox_sessions`), created by the `session.started` webhook **and** by reconciliation: every reaper run lists provider sessions (`sandbox.listSessions`) for each of our sandboxes and inserts missing rows, including resumed ones.
- The reaper reads provider session data (duration, `activeCpuUsageMs`, `networkTransfer`) after stop and books cost. **Unknown or missing values are booked at worst case**: 100% CPU of the vCPUs and wall time up to `deadline_at`. Running sessions are accrued pessimistically on every cap check. Snapshot storage is in the caps.
- Reaper also stops: provider-running with no DB running row, DB-running whose provider status is stopped (closes the row), deadline passed plus grace, CPU burn (7.x R7: sample load every 2 minutes; kill after 20 minutes above 80%), and deletes sandboxes idle over 7 days with `deleteOrphanSnapshots: true`.
- Cron frequency on this account is UNVERIFIED (`vercel.json` has an hourly and a 15-minute cron). The design does not depend on speed because of the dead-man timeout.

### 5.6 Caps (R8)

Per org, **rolling UTC daily and monthly** caps, `monthly = paid seats x SEAT_CAP`, `daily = monthly / DAILY_SHARE`, plus a per-user hours cap. `SEAT_CAP` is 40% of the seat price (about EUR 6 of EUR 15). Running sessions and snapshot storage count. Evaluated in `open`, in every lease extension and in the reaper. When exhausted: no extension, no auto-resume, a clear member message. `planOf` cached 5 minutes, fail closed.

### 5.7 Separate team, kill switch (R10)

A separate Vercel team for sandboxes, a minimum-scope access token, and `stop-all` (`POST /api/v1/cloud/sandbox/stop-all`, `cronAuthorized`): flips a server kill flag (checked by `open`, `prewarm`, lease), stops every tagged sandbox, and parks sessions. Triggered by the team budget's `budget.reached` webhook (HMAC verified; shape UNVERIFIED), by an admin button on the admin page, and by the daily cost alert. Concurrency caps in `open`: per org `MAX_ORG_RUNNING`, global `MAX_RUNNING`. Sandbox names are a hash of `(org, project)`, not a truncation (R3), and per-project count is 1 so no sprawl; per org LRU deletion applies.

## 6. Data model

### 6.1 One migration per phase (M9)

Write only phase 1 now: `supabase/migrations/20261205120000_cloud_sandboxes.sql`. Later phases add: participants (nullable `user_id` plus `guest_key` for guests, B3), per-org limits, per-project env (sealed), usage event kinds. They are described, not written.

```sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_sandboxes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null unique references public.team_projects (id) on delete cascade,
  provider text not null default 'vercel' check (provider in ('vercel')),
  provider_name text not null unique check (char_length(provider_name) between 3 and 80),
  region text not null check (char_length(region) between 2 and 20),
  repo text not null check (repo ~ '^[a-z0-9_.-]+/[a-z0-9_.-]+$'),
  share_session_id text references public.share_sessions (id) on delete set null,
  state text not null default 'creating'
    check (state in ('creating', 'installing', 'starting', 'running', 'warning', 'stopping', 'stopped', 'failed', 'deleted')),
  failed_stage text check (char_length(failed_stage) <= 60),
  base_sha text check (char_length(base_sha) <= 64),
  lock_hash text check (char_length(lock_hash) <= 80),
  host_version text not null check (char_length(host_version) <= 40),
  provider_session_id text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  stopped_at timestamptz,
  last_activity_at timestamptz,
  last_activity_by uuid references auth.users (id) on delete set null,
  deadline_at timestamptz,
  prewarmed_at timestamptz,
  snapshot_bytes bigint check (snapshot_bytes >= 0)
);

create table if not exists public.cloud_sandbox_sessions (
  provider_session_id text primary key,
  sandbox_id uuid not null references public.cloud_sandboxes (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  started_at timestamptz not null,
  stopped_at timestamptz,
  stop_reason text check (stop_reason in ('requested', 'snapshot', 'timeout', 'exited', 'error', 'budget', 'cap', 'abuse', 'orphan', 'kill')),
  duration_ms bigint check (duration_ms >= 0),
  active_cpu_ms bigint check (active_cpu_ms >= 0),
  ingress_bytes bigint check (ingress_bytes >= 0),
  egress_bytes bigint check (egress_bytes >= 0),
  cost_micros bigint not null default 0 check (cost_micros >= 0),
  cost_is_worst_case boolean not null default true,
  reconciled_at timestamptz
);

create index if not exists cloud_sandboxes_org_idx on public.cloud_sandboxes (org_id, state);
create index if not exists cloud_sandboxes_created_by_idx on public.cloud_sandboxes (created_by);
create index if not exists cloud_sandboxes_last_activity_by_idx on public.cloud_sandboxes (last_activity_by);
create index if not exists cloud_sandboxes_share_idx on public.cloud_sandboxes (share_session_id);
create index if not exists cloud_sandboxes_live_idx on public.cloud_sandboxes (deadline_at) where state in ('running', 'warning');
create index if not exists cloud_sandbox_sessions_sandbox_idx on public.cloud_sandbox_sessions (sandbox_id);
create index if not exists cloud_sandbox_sessions_org_idx on public.cloud_sandbox_sessions (org_id, started_at);
create index if not exists cloud_sandbox_sessions_project_idx on public.cloud_sandbox_sessions (project_id, started_at);

alter table public.cloud_sandboxes enable row level security;
alter table public.cloud_sandbox_sessions enable row level security;

revoke all on public.cloud_sandboxes from anon, authenticated;
revoke all on public.cloud_sandbox_sessions from anon, authenticated;

grant select on public.cloud_sandboxes to authenticated;
grant select on public.cloud_sandbox_sessions to authenticated;

drop policy if exists cloud_sandboxes_read on public.cloud_sandboxes;
create policy cloud_sandboxes_read on public.cloud_sandboxes for select
  using (org_id in (select public.auth_org_ids()));

drop policy if exists cloud_sandbox_sessions_read on public.cloud_sandbox_sessions;
create policy cloud_sandbox_sessions_read on public.cloud_sandbox_sessions for select
  using (org_id in (select public.auth_org_ids()));

commit;
```

Not run. After review: apply, `node scripts/schema-drift-check.mjs`, `npm run db:types` (never hand-written). Fixes against v1: policies are preceded by `drop policy if exists`; no "enabled default" column exists, enablement is the env allow-list (`SANDBOX_ORG_IDS`, absent means off), so the v1 contradiction is gone; the sandbox row is per project (`project_id` unique), not per branch.

### 6.2 `base_sha`

Stored at create from the resolved commit. On resume compare with the branch head: unchanged means nothing to do; moved and the working tree clean means fast-forward by re-fetching the tarball diff; moved and dirty shows one conflict notice and keeps the working tree. PRs carry `base_sha` (`pull()` already takes `commit`).

### 6.3 Service-role register

New entries in `src/lib/server/db/service-role-uses.ts`, each one row with `path`, `why`, `tables` (and `org_id` copied from `team_projects`, never from the request): (1) `cloud-sandbox/ledger-db.ts` for open/status/activity/stay/stop/prewarm after the route checked user, membership and plan; (2) the webhook route (no user; trust is the signature); (3) the reaper and `stop-all` crons (no user). `touchSession` on `share_sessions` runs under (1) or (3).

## 7. Sleep and resume UX

Requirement: ultra smooth when the sandbox stops, sleeps, restarts or resumes. Today's equivalents: `share/snapshot.ts` and `/s/[id]/snapshot` (`snapshotFile` in `src/lib/server/cloud/snapshot.ts`, bucket `share-snapshots`) show a static read-only app for an ended session; `boot-view.ts` and `Phase` show boot progress; `unsaved.ts`/`leave.ts` guard unsaved work. v2 builds on those.

### 7.1 Instant shell (target under 300 ms)

`/s/[id]` and the project route render **from our own server data, before the sandbox is up**: the page `load` returns, in the first HTML, the sleep manifest summary (7.2) and the `share_sessions`/`cloud_sandboxes` state. The shell paints: the last preview screenshot (CDN image), the file tree, the Changes list, the participants (relay state is empty until the host is up, so last known), and a small non-modal "waking up" status line with the phase. Never a blank screen, never a spinner-only page, never a modal for waking. All data is cached-readable by members: the screenshot and manifest live in a private bucket read through the existing member checks (`visitorDb`-style, already declared for `share_*`; a new bucket needs its own `service-role-uses` row).

### 7.2 Sleep manifest

During the 60-second warning (5.4) the host writes and uploads, via a server-minted signed upload URL (the pattern of `closeSession`'s `uploadUrl` and `createVersion`/`versionPathOf` in `sessions.ts`, **without** closing the session, which `closeSession` would do; a new `uploadSleepManifest(db, session)` is added): `screenshot.png` (the host already answers `AskKind.Screenshot`), `tree.json` (file list), `changes.json` (the Changes rows, from the journal or git diff, 3.5), and view state (route, scroll, selection per participant). Total size is small (screenshot capped like `MAX_PNG_CHARS`). Whether the host can produce a screenshot while the preview is unfocused is UNVERIFIED.

### 7.3 Prewarm (cheap, cancellable, members only)

`POST /api/cloud/sandbox/prewarm { project }` starts a resume when intent shows, not on load. Intent signals: hover or touch of a project card in `/app`, a member opening the Live link, and the warning dialog's Stay (which only needs to extend, not resume). Rules:

- Members with an active plan and cap headroom only; guests, bots, anonymous requests and prefetch navigations (`Sec-Purpose: prefetch`) never start it. POST only, authenticated, rate limited (3 per minute per user, deduplicated per project).
- State `stopped -> resuming` by CAS with `prewarmed_at` set and a short lease `PREWARM_WINDOW_MS` (2 minutes). **A prewarm that is never used is not an activity**, so the platform timeout stops it inside the window; an explicit cancel (`pointerleave` and no click after the window) calls `stop` only if the row is still prewarm-only.
- The click converts a prewarm into a normal open with the same CAS, so a prewarm and a click never resume twice.
- Measure click to interactive preview (`sandbox_click_to_preview_ms`) and prewarm hit rate. On a phone the head start from `touchstart` is about 100 ms, so most of the gain comes from list-level intent and from the Live link open, which the numbers in phase 0 must confirm.
- Cost discipline: prewarm never starts for a sandbox over its cap, never for a project without a member's explicit visit, and logs a ledger row so unused prewarms are visible.

### 7.4 Seamless reconnect

Same share session id (3.5), so open tabs reattach without a manual reload: the editor webview's socket to the relay reconnects (the relay gives `host offline` to visitors while the host is down and `announce()` when the host replaces, `session.ts`); roles, selection and view state live in relay presence/`view`, so guests and editors keep their place. The preview reloads only when the dev server answers again (the shell waits for the host's readiness frame, then reloads once); HMR state is restored where the framework supports it, otherwise a normal reload with route and scroll from the manifest. Reconnect behaviour of the webview transport on a dropped relay socket is UNVERIFIED; the plan adds an exponential backoff there if absent.

### 7.5 No lost work

- **Open tabs.** While the host is waking or asleep, edit gestures in an already-loaded webview go to a **persistent edit queue** in the webview transport (IndexedDB keyed by sid, entries removed only on the host's ack, each with a sequence number and the `at` target `gate.ts` already keys locks on). On host-up they replay in order through the normal host queue (ADR 0001). A conflict (another editor changed or holds the element, per-element lock in `gate.ts`) shows **one** notice with who and the choice to retry or discard; nothing is dropped silently. The relay does not buffer, so the queue is client-side (relay unchanged).
- **Fresh tab while asleep.** The webview itself is served by the host, so a fresh tab shows the cached shell (7.1) and wakes on a member action; edits begin when the host is up. This is stated, not hidden.
- **First edit wakes for members only.** The queue's first entry triggers `wake` (member, plan, caps). Guests' edits are refused with "ask the host", never queued toward a wake.
- **Unsaved always recoverable.** Queue persisted locally plus the persisted journal; `Download patch` (`patchOf`, `patch.ts`) stays available; the sleep manifest holds `changes.json`.

### 7.6 Graceful sleep

During the warning the host flushes and snapshots (5.4). After sleep tabs show "paused, resumes when you edit" with the preview frozen at the last frame (the screenshot or the last live frame), not an error. The first edit by a member wakes; guests and viewers see the paused state and "host offline" semantics of ADR 0001 with the last snapshot.

### 7.7 Failure paths (every state: a human message and one action)

| State | Message | One action |
|---|---|---|
| Resume fails or the snapshot is missing (`snapshot_not_found`) | "Rebuilding your project, this takes a minute" with progress | automatic fresh bootstrap (5.2); if the project may run in the VM, offer the browser VM as the single button |
| Install fails | the classified cause (`boot-error.ts` classes) | Retry |
| Relay unreachable or closed (410) | "Live collaboration is reconnecting" | automatic retry with exponential backoff; if closed, use `successor_sid` (3.5) |
| Cap reached | "Your team's sandbox time for today is used" | Ask an owner / Open in browser if allowed |
| Plan lapsed | the `PlanRefusal` text | Upgrade |
| Budget stop or kill switch | "Paused to protect your budget" | Resume (member) when allowed |
| Warning | "Stops in N s" | Stay (members); guests: "ask the host" |
| Conflict after resume (`base_sha`) | one notice | Keep mine / Reload from branch |

### 7.8 Targets and tests

Targets: shell first paint under 300 ms on a warm connection; interactive preview after resume **to be measured in phase 0** (a working goal is 20 s p50 without prewarm, 5 s perceived with it; not documented by Vercel, UNVERIFIED); reconnect without any manual reload.

E2E tests (Playwright, one browser context per person, magic-link sign-in per `LESSONS.md` "Local two-browser run of comments"; only these critical paths):

1. Two-person session survives sleep and resume: both stay in place (selection, scroll), same Live link, no reload.
2. An edit made while the sandbox is asleep is queued, wakes it (member only), and replays in order, then Changes lists it.
3. Resume after a missing snapshot falls back to a fresh bootstrap with progress and ends in a working editor.
4. Prewarm never starts for a guest or anonymous request and a prewarm unused is stopped within the idle window.

## 8. Cost model

All rates Vercel Pro `iad1` ([pricing](https://vercel.com/docs/sandbox/pricing)): Active CPU $0.128 per vCPU-hour of utilization; provisioned memory $0.0212 per GB-hour while running (1-minute minimum, idle included); creations $0.60 per million; snapshot storage $0.08 per GB-month; stopped sandbox $0. 1 vCPU / 2 GB only (Vercel's own table: idle day $1.05, busy day $4.09, both reproduced). USD and EUR are treated as 1:1 for the margins below, an approximation (UNVERIFIED rate).

Per hour at 1 vCPU / 2 GB: memory $0.0424; CPU $0.128 times utilization. **Expected** at 20% CPU: $0.068 per hour (the 20% is a guess to be replaced by one week of measured `activeCpuDurationMs` on our own org, U3, UNVERIFIED). **Pessimistic booking** at 100% CPU: $0.170 per hour (what the ledger books when data is missing).

Per editor per month, plus $0.24 for two persisted projects of 1.5 GB each and about $0.011 per install (4 minutes at 100% CPU, 2 GB):

| Profile | Hours | Expected cost | Margin at EUR 15 | Margin at EUR 12 | Pessimistic cost | Margin at EUR 15 | Margin at EUR 12 |
|---|---|---|---|---|---|---|---|
| Light | 14 | $0.95 + 0.26 = $1.21 | 92% | 90% | $2.39 + 0.26 = $2.65 | 82% | 78% |
| Medium | 40 | $2.72 + 0.26 = $2.98 | 80% | 75% | $6.82 + 0.26 = $7.08 | 53% | 41% |
| Heavy | 80 | $5.44 + 0.26 = $5.70 | 62% | 53% | $13.63 + 0.26 = $13.89 | 7% | -16% |

These are only the sandbox-routed hours, and under U3 a user lands there only for a heavy project or a phone, so a typical seat sits well under the "Medium" row.

Per org, scale: 10 / 100 / 1,000 seats, expected medium profile: $30 / $298 / $2,980 per month; pessimistic heavy profile: $139 / $1,389 / $13,890 per month, which the caps below prevent.

**Worst case per org under the caps.** Monthly cap = seats x `SEAT_CAP` (40% of price, about EUR 6 per seat). So an org of 10 seats is bounded at about $60 per month of compute plus snapshots, whatever its sessions do, because running sessions are accrued pessimistically and the lease refuses to extend. Overshoot is bounded by the in-flight gap (running sessions times $0.17 per hour times the 2-minute check interval) plus the single idle window. **Worst case globally**: the separate Vercel team has a low hard budget; with every in-app guardrail failed a sandbox is still bounded by the platform timeout (24 h max session on Pro: $4.09 per sandbox per busy day at 1 vCPU / 2 GB), and `MAX_RUNNING` caps the count. The kill switch (5.7) is the last line; its trigger `budget.reached` is UNVERIFIED, which is why it is also hooked to the daily alert and an admin button.

## 9. Security and abuse

- **No secrets of ours in the sandbox.** No Supabase key, no GitHub token (brokered), no `FEEGA_CLOUD_SECRET`; only the host token with `exp` bounded to the session (2.1). `credentials: { npm: true }` is never used.
- **Org isolation.** One sandbox per project, name = hash of `(org, project)`, tags `{ app, org, project }`; the org is derived from `team_projects`, never from request input (rule at the top of `service-role-uses.ts`). One dedicated team and token.
- **Network.** Open egress with GitHub token brokering and denied private ranges (5.2), live-updatable. Host-side byte counter on relay traffic with a hard stop per session and a visitor cap beyond `MAX_VISITORS` (R4); allowance and overage verified before launch (UNVERIFIED).
- **Forged activity.** Activity comes only from members' own `/s/<sid>` shells with their session, accrued at 100% CPU, bounded by `MAX_SESSION_MS` 4 h, the per-user and org caps and the CPU-burn kill (R7: load sampled every 2 minutes, kill after 20 minutes above 80%). A malicious dependency that spoofs the iframe message can only extend a session whose member tab is open.
- **User `.env`.** Not in the tarball. Phase 2: per-project sealed env, injected per `runCommand` (not `update()`); the UI states the values are visible to the project's own code. Per-domain brokering preferred for API keys.
- **Webhooks.** Verify `x-vercel-signature`, deduplicate on `(type, session.id, expiresAt)`, treat payloads as data.
- **Rate limits.** `open` per user, `activity` and `status` throttled server-side, `prewarm` 3 per minute. Installs per project per day. Resumes count toward the open limit.
- **Proxy CA.** Brokering terminates TLS for rule domains with a per-sandbox CA installed by Vercel (security page); tools with their own CA bundle need it.

## 10. Observability

- `EVENTS` in `src/lib/server/telemetry/usage.ts` is a fixed list (and `usage_event_kinds` is the DB registry, FK `usage_events_event_fkey`), so a new event needs both the code list and a registry row. Because cost is money, **the service emits server-side events; the client is never trusted to report cost** (M8). Client-emitted events carry only the runtime choice reason and timings. Event names (added in the phase 2 migration with the registry rows): `sandbox_runtime_chosen`, `sandbox_ready`, `sandbox_resumed`, `sandbox_warned`, `sandbox_stay`, `sandbox_stopped`, `sandbox_failed`, `sandbox_cap_hit`, `sandbox_prewarm`, `sandbox_click_to_preview`.
- Admin Billing page: `AdminPage.Billing` with `extras: [AdminExtra.Billing]` in `src/lib/admin/pages.ts`, loaded by `adminPageLoad` (`src/lib/server/admin/stats-live.ts`). Add `AdminExtra.Sandbox`, a pure `sandboxCostOf(rows)` in the style of `src/lib/server/admin/billing-metrics.ts`: month to date and projected cost, cost per paying seat vs `monthlyCents`, top five orgs, idle-waste ratio, ready times, failure rate by stage, cap hits, prewarm hit rate, count of worst-case-booked sessions.
- Alerts: the team budget (separate team), our daily projected cost (admin email; the repo's admin alert channel is UNVERIFIED), any `abuse` stop, orphan count above zero twice in a row, webhook signature failures. Vercel custom monitors need Observability Plus (overview page) and are not relied on.

## 11. `inspect/` and `npx/` change list

With the relay path, what is still needed versus what disappears:

| Item | v1 | v2 |
|---|---|---|
| Bind address (`editorServer` hard-codes `HOST = '127.0.0.1'`) | needed | gone (host dials out) |
| `SocketOrigin.Remote` | needed | gone (`SocketOrigin.Tunneled` exists for relay) |
| Fixed preview port (`devProxy` listens on 0) | needed | gone |
| Token gate on both servers | needed | gone (relay verifies tokens) |
| `devProxy` emits `127.0.0.1` origins and rewrites `Location` | needed | unchanged: the relay tunnels the proxy as for any host; multiple proxied servers behave as today (UNVERIFIED, spike) |
| `page-bridge.ts:59` accepts only `LOCAL_ORIGIN` or own origin | blocker B1 | only if the preview is on another origin than the editor (2.2) |
| `embedder.ts` same-origin parent | blocker B2 | only if the member shell uses the Cloud bridge: `FEEGA_EMBEDDER_ORIGIN` plus `event.origin` check |
| Panel CSP `frame-src 'self' ${LOCAL_FRAMES} ${PRO_PREVIEWS}` (`panel-html.ts`) | add sandbox origin | verify the relay origin is covered, add a test (M4) |
| Share-attach mode (`FEEGA_SHARE_SID`, host token, skip `startSession`) | n/a | **new** |
| `HostMode.Sandbox`, `Record<HostMode, EditorWiring>` | `if` | table |
| Hide the Git panel; set git remote for `projectFactsOf` | n/a | **new** (M7) |
| Flush endpoint and sleep manifest upload | n/a | **new** |
| Persistent edit queue in the webview transport; reconnect backoff | n/a | **new** (7.4, 7.5) |
| `AskKind.EditFile`, `ReadFile` and `hostAnswers`/`gate.ts` rules | n/a | **new** (3.4) |
| Telemetry events | n/a | server-side only (section 10) |

Per `CLAUDE.md`, each change to the extension or npx updates `web-docs/` in the same PR and adds a changelog entry; every paid lesson goes in `LESSONS.md`; PRs go to `dev`.

## 12. Rollout and tests

**Phase 0, spikes (about 2 days; each needs your go because it costs cents; I created none).**

| Spike | Question |
|---|---|
| S1 | Real iPhone: does the `oh.feega.app` shell frame the relay preview and keep a session (cookies, Safari tracking prevention)? The relay `auth()` sets a visitor cookie (`relay/src/index.ts`); Live links already depend on it. |
| S2 | Does `page-bridge` / `embedder` need changes with the preview behind the relay (2.2)? Is the CSP enough? |
| S3 | Cold and warm resume time with a 1.5 GB `node_modules`; time to interactive preview. |
| S4 | Does `platform.store(Stored.History)` land in the snapshot? Does Changes survive stop and resume? Listener check (`lsof`/ports), sign-in loopback, `$HOME` state. |
| S5 | Does the relay DO close a host-less session after `IDLE_MS`? (3.5) |
| S6 | Brokered `api.github.com` tarball for a private repo; deny-by-default policy blocks nothing the install needs. |
| S7 | Real `activeCpuDurationMs` of a dev server under editing (feeds the cost table). |
| S8 | `budget.reached` webhook shape and `stop-all` end to end on the separate team. |

**Phase 1 (about one week after spikes).** Only our own org, behind the flag (`SANDBOX_ORG_IDS`, not `CLOUD_ORG_IDS`). Collaboration through the relay works from the first milestone: members auto-join, a guest Live link works, MCP `read_file`/`edit_file` through `/ask`. Scope: provider port plus Vercel implementation, phase 1 migration, idempotent open, bootstrap with deny-by-default and brokering, share-attach mode, server-owned heartbeat, lease CAS, 5-minute idle, 60-second warning dialog with Stay for members, sleep manifest and instant shell, wake by member, re-attach with the same sid, ledger with worst-case booking, reaper, kill switch, seat caps. Out: auto selection for customers, prewarm, env editor, scale-up, PC relay in sandbox mode.

**Minimal guardrails before any customer** (hard gate): the ledger reconciles every session; caps with running sessions and snapshots; kill switch tested; separate team with a hard budget; deny-by-default policy; CPU-burn kill; one week of measured `activeCpu` from our org; cost per session within 2x the model.

**Phase 2.** Customers on a paid plan: selection table with facts route, prewarm, participants and limits migrations, server-side telemetry, admin cost line, alerts. **Phase 3.** Env editor, PC relay with the sandbox as host peer, finer caps. **Phase 4.** Scale-up after measuring, custom image.

**Tests.** Pure units first and watched failing: `runtimeOf`, `lease.ts` (CAS, caps, `MAX_SESSION`), `cost.ts` against section 8, webhook dedupe, `sandboxCostOf`. Route tests with a fake provider (`projects.cloud.test.ts` style): open is idempotent under concurrent calls, `activity` extends once, `stay` refused unless `running`/`warning`, anonymous/guest wake refused, prewarm refused for guests. Wiring trace per CLAUDE.md: project card in `/app` to `open` route to `service.ts` to provider to `cloud_sandboxes` to what the member sees. Real-device: iPhone with traidue.com (not Playwright's iPhone profile, which has no memory cap), cold and warm. Two-person live collaboration, plus the four E2E paths of 7.8. MCP: `edit_file` while running goes through the host queue, while stopped commits to GitHub and never wakes.

**Success metrics** (targets to confirm): heavy-repo phone open success 95% or better; shell first paint under 300 ms; resume to interactive preview measured and then budgeted; reconnect with zero manual reloads; idle-waste share under 15%; cost per active hour under $0.10 expected; zero orphans after a reaper run; zero guest or bot wakes.

## 13. Open questions for the user

1. Phones with a light repo stay on the VM under cost-last (rows 3 and 4). Confirm, or keep "every phone goes to the sandbox".
2. `SEAT_CAP` at 40% of the seat price (about EUR 6): right, and what is the per-user cap and the daily share?
3. Does the relay closing a host-less session after 30 minutes make the Live link die, and are you willing to accept the `successor_sid` redirect if so (no relay change)?
4. Is a fresh tab opened while the sandbox is asleep allowed to show only the cached shell until it wakes (the webview is served by the host)? Serving the webview from `oh.feega.app` would remove that, at the cost of a bigger change.
5. Guests count on the host org's caps (they only ride a member's lease). Confirm.
6. Which admin channel receives the cost alerts?
7. Region for first create (`iad1` default); Europe users would prefer a European region, and the region is permanent per project.

## 14. UNVERIFIED (remaining)

1. Relay DO behaviour after `IDLE_MS` for a host-less session (closed or reusable).
2. `platform.store(Stored.History)` location and whether it persists into the snapshot; hence whether Changes and undo survive stop (M9).
3. Whether preview behind the relay needs the `page-bridge`/`embedder`/CSP changes (S2); `devProxy` behaviour for several proxied servers through the relay.
4. iPhone Safari framing a relay-origin editor inside `oh.feega.app` (S1).
5. Webview transport reconnect and backoff on a dropped relay socket; whether the host can screenshot an unfocused preview.
6. Resume latency and time to interactive preview; effect of prewarm on phones.
7. Active CPU of a dev server (all expected costs); data transfer allowance and overage for relay egress.
8. `budget.reached` webhook payload and HMAC scheme; separate-team budget scoping; cron minimum frequency here; whether the runtime has OIDC (the plan uses an access token).
9. `GET /v1/billing/charges` granularity.
10. The exact host-side listener check, sign-in loopback and `$HOME` state in the sandbox image; which package managers the Node 24 image ships beyond `corepack`.
11. GitHub App user token lifetime (assumed 8 hours) and the exact tarball endpoint in `hub.tarball`; brokered header for private-repo tarball.
12. The `AskKind` names for read/edit file on `feat/mcp-live-session`, and which MCP service-role entries already exist there.
13. Which plan state covers a solo paid user (`TeamPaid` needs seats above 0).
14. EUR/USD rate used in the margins; regional rates other than `iad1`.
15. Fly Sprites, not researched.
16. Admin alert channel in this repo.
17. Whether `closeSession`-style snapshot upload can be reused without closing the session (7.2); a new `uploadSleepManifest` is assumed.

## 15. Vercel doc URLs used

Overview https://vercel.com/docs/sandbox, pricing https://vercel.com/docs/sandbox/pricing, SDK https://vercel.com/docs/sandbox/sdk-reference, persistence https://vercel.com/docs/sandbox/concepts/persistent-sandboxes, security https://vercel.com/docs/sandbox/concepts/security, firewall https://vercel.com/docs/sandbox/concepts/firewall, authentication https://vercel.com/docs/sandbox/concepts/authentication, expose a port https://vercel.com/docs/sandbox/examples/expose-a-port, lifecycle webhooks https://vercel.com/docs/sandbox/lifecycle-webhooks, local `vercel sandbox --help` (CLI 68.6.0).

## 16. Phase 0 results (2026-12-05)

Run with the `@vercel/sandbox` SDK 5.2.0 and the `vercel` CLI 68.6.0 on the existing team `andreabuttarelli` (Pro), linked project `prj_2XbPjehleZ9ulUYweIMKtmcjzOHC`. Two sandboxes (`feega-spike-a`, `feega-spike-b`), never more than one running, each `node:24`, fra1, 1 vCPU / 2 GB, timeout 10 min, persistent. App: Vite 5.4 + React 18 (62 packages, 40 MB `node_modules`), not a heavy repo. Raw logs: `/private/tmp/claude-501/-Users-andreabuttarelli-Documents-GitHub-dazero/1ef646a9-66cd-4872-b3d2-4ba2df96ee08/scratchpad/sandbox-spikes/raw.log` (and `s2.out`, `sim-final.log`). Estimated spend about $0.007 (section 16.10).

### 16.1 Summary

| Spike | Verdict | Key numbers |
|---|---|---|
| S1 ports | Done | Public, unauthenticated URL `https://sb-<12 chars>.vercel.run`, stable across stop/resume. The platform adds no X-Frame-Options, CSP, CORP, COOP or CORS. WebSocket stays up. |
| S2 outbound | Done | The relay is reachable under the default and under a deny-by-default policy (HTTP 401 on `/host` without a token); WSS to an echo host works in both; every other host fails with `EAI_AGAIN`. |
| S3 resume | Done, small repo only | `get({resume:true})` 0.8 s, first command 1.4 s, dev server answering 4.5 s. Cold create 1.2 s, `npm install` 11.7 s. Snapshot 172 MB. |
| S4 idle CPU | Done, floor only | 5 min idle dev server: whole session 4.6 s Active CPU of 306.8 s (1.5%). |
| S5 wake rules | Done | `Sandbox.get` without resume, the public URL and `sandbox list` do not wake; `runCommand` and `get({resume:true})` do. |
| S6 webhook | Skipped | Needs a dashboard webhook; not touched. |
| S7 tooling | Done | node v24.23.0, npm 11.21.3, pnpm 11.29.0, corepack 0.36.0, git 2.53.0, GNU tar 1.35. **yarn is missing.** |
| S8 iPhone | Simulator only | Frame renders and `postMessage` works; **third-party cookies are not stored**; `localStorage` works. |

### 16.2 S1 Exposed port

Two ports exposed at create (`ports: [5173, 3001]`), each gets its own subdomain: `https://sb-6odvehgysxo8.vercel.run` (5173) and `https://sb-51yb0t9pid8k.vercel.run` (3001). The names are random (12 chars `[a-z0-9]`, about 60 bits), created at sandbox creation, and **identical after stop and resume** (checked: `url same as before? ... "plainSame":true`). There is no authentication on the URL.

Headers of a plain Node server that sets none (so only what the platform adds), from `s2.out`:

```
HTTP plain GET -> 200 {"cache-control":"public, max-age=0, must-revalidate","connection":"keep-alive","content-length":"8","content-type":"text/plain; charset=utf-8","server":"Vercel","strict-transport-security":"max-age=63072000","x-vercel-id":"fra1::..."}
HTTP plain GET Origin -> 200 (same, no access-control-allow-origin)
HTTP plain OPTIONS preflight -> 200 (same, no access-control-*)
```

Plus `x-vercel-internal-*` diagnostics. So: no `X-Frame-Options`, no `Content-Security-Policy`, no `Cross-Origin-Resource-Policy`, no `Cross-Origin-Opener-Policy`, no CORS headers from the platform. Whatever the app sends passes through (a `Set-Cookie` with `SameSite=None; Secure; Partitioned` came through). Vite 5.4 itself answers with `vary: Origin` and no `access-control-allow-origin` for `https://oh.feega.app` (its default CORS allows only localhost origins), so a cross-origin fetch from the shell to a Vite preview needs `server.cors`. Vite also needs `server.allowedHosts: true` or it refuses the `*.vercel.run` host. A port nobody listens on answers `502` with `x-vercel-error: SANDBOX_NOT_LISTENING`; a stopped sandbox answers `410 SANDBOX_STOPPED`.

WebSocket: `wss://sb-6odvehgysxo8.vercel.run/?token=x` with subprotocol `vite-hmr`: `WS vite-hmr events after 20s {"state":1,"ev":["open","msg {\"type\":\"connected\"}"]}`. It stayed open for the 20 s watched (no longer test).

### 16.3 S2 Relay outbound

A script inside the sandbox sent an HTTP Upgrade request to `relay.feega.link/host` (no token, nothing secret) and opened `wss://ws.postman-echo.com/raw`:

```
default policy:  relay.feega.link/host HTTP 401 | wss://ws.postman-echo.com/raw WS echo hello | example.com 200 | registry.npmjs.org 200
deny policy {allow:[relay.feega.link, ws.postman-echo.com]} applied with sandbox.update() (1.0 s):
                 relay.feega.link/host HTTP 401 | WS echo hello | example.com ERR EAI_AGAIN | registry.npmjs.org ERR EAI_AGAIN
```

Second sandbox created with the deny policy `allow:[registry.npmjs.org, relay.feega.link, ws.postman-echo.com]` from the start: `npm install` worked (12.1 s), `github.com` and `example.com` failed with `EAI_AGAIN`, the relay answered 426 on a plain GET and 401 on an Upgrade request, and the WSS echo worked. Blocking is at DNS level. A completed WebSocket handshake with the relay was not tested because that needs a token (not sent); the 401 shows the request reaches the relay worker. The exposed port still served while the deny policy was active. The policy **persisted across stop/resume** (`after resume {"policy":{"allow":["relay.feega.link","ws.postman-echo.com"]}}`) and appears in the stop result.

### 16.4 S3 Resume latency

Times from `s1.mjs`/`s2.mjs`, measured from the laptop (Italy to fra1), tiny app:

| Step | ms |
|---|---|
| `Sandbox.create` (fra1, node:24) | 1,186 (712 in the second run) |
| `npm install` (62 packages, 40 MB) | 11,700 (12,144 under deny policy) |
| `vite` start to first 200 on the public URL | 1,219 |
| `stop()` (includes the snapshot) | 3,462 and 3,422 |
| `Sandbox.get({resume:true})` | 804 |
| resume to first command done | 1,430 |
| resume to Vite answering 200 on the public URL (Vite started by us) | 4,533 (Vite start alone 1,642) |

Snapshot after stop: `sizeBytes` 172,443,336 (165 MiB; the empty node:24 image is about 130 MB of that, the app adds about 40 MB), `expiresAt` 30 days by default, `creationMethod: automatic`. Every stop created a new snapshot with a `parentId` chain (3 snapshots for sandbox A after 3 stops, since `keepLastSnapshots` was not set). Processes did not survive resume (`ps` showed no vite), `/vercel/node_modules` did, so install-once works. The working directory is `/vercel`, not `/vercel/sandbox`.

Not measured: a 1.5 GB `node_modules` (not worth the budget); resume time with a large snapshot is UNVERIFIED and must be re-measured in phase 1 with a real repo.

### 16.5 S4 Active CPU of an idle dev server

Session 2 (resume, restart `vite` and a trivial Node server, 5 minutes with no commands at all, then stop):

```
ps: 633 05:02 00:00:01 node /vercel/node_modules/.bin/vite     (1 s of CPU in 5 min, including startup)
loadavg 0.00 0.00 0.00 ; pressure/cpu some avg300=0.12
stop result: "duration":306834,"activeCpuDurationMs":4625,"networkTransfer":{"ingress":17227,"egress":10625}
```

So 4.6 s Active CPU in 306.8 s = 1.5% of one vCPU, and that includes the resume, the Vite startup and a handful of requests. Other sessions: first session 10.2 s CPU in 54 s (install and probes), second sandbox 7.1 s in 64.7 s (install), a 2 s resume cycle 1.2 s. **Caveats:** nothing was editing, the app is tiny, and the Feega host process (`cli.cjs` with its relay socket) was not running. This is a floor, not the real number; section 8's 20% remains the planning value until a week of real use is measured.

### 16.6 S5 What wakes a sandbox

| Call | Result |
|---|---|
| `Sandbox.get({name})` without `resume` | 260 to 317 ms, `status: stopped`, no wake |
| `sandbox.domain(port)` on a stopped sandbox | returns the URL string, no wake |
| GET on the public URL of a stopped sandbox | 502, then 410 `SANDBOX_STOPPED`; status still `stopped` 3 s later |
| `vercel sandbox list --all` | shows `stopped`, no wake |
| `Sandbox.get({name, resume:true})` | resumes, 804 ms |
| `sandbox.runCommand` on a stopped sandbox | auto-resumes, 1,423 ms, `status: running` |

Not tested (documented as waking): `extendTimeout`, `readFile`, `writeFiles`. `Sandbox.list` with `namePrefix` needs `sortBy: 'name'` (400 otherwise).

### 16.7 S6 `sandbox.session.expiring` webhook

Skipped: it needs a webhook configured in the dashboard, which the brief ruled out. Still UNVERIFIED.

### 16.8 S7 Tooling on `vercel/sandbox/node:24`

```
node v24.23.0 | npm 11.21.3 | pnpm 11.29.0 | corepack 0.36.0 | git 2.53.0 | tar (GNU tar) 1.35
yarn: Status code 400 ... executable file not found in $PATH: yarn
Linux 6.18.56 x86_64, nproc 1, Mem 2286 MB, / 64G (1.7G used), cwd /vercel
```

npm 11.21 prints `npm warn install-scripts 1 package has install scripts not yet covered by allowScripts: esbuild@0.21.5`. The install still worked (esbuild ships its binary as an optional package), but a project whose dependency needs a postinstall may not get it run: UNVERIFIED which projects break. The stop result reports `"runtime":"node22"` while the shell has v24: a label, not the real version.

### 16.9 S8 iPhone Safari framing: simulator, not a device

Xcode iOS Simulator, iPhone 15, iOS 17.5, Mobile Safari (`Version/17.5 Mobile/15E148`). A local page on `http://localhost:8099` (stand-in for `oh.feega.app`) iframes `https://sb-7fo1x74ibt6m.vercel.run`, a Node server in sandbox B that sets two cookies (`SameSite=None; Secure`, and one also `Partitioned`) and reports back with `postMessage`. Page loaded, then loaded again (`sim-final.log`, screenshot `shot2.png` in the scratch dir):

```
frame load event, message from origin https://sb-7fo1x74ibt6m.vercel.run received
load 1: cookieSeenByServerOnThisLoad "", docCookie "", localStorageCount "1", hasStorageAccess false, fetchEcho.seen ""
load 2: cookieSeenByServerOnThisLoad "", docCookie "", localStorageCount "2", hasStorageAccess false, fetchEcho.seen ""
```

Findings: the iframe renders and cross-origin `postMessage` both ways works; `localStorage` inside the frame works and survives a reload; **cookies set by the framed cross-site origin are not stored and not sent**, with either cookie variant (`Partitioned` is not honoured by this Safari). `requestStorageAccess()` was not tried. This is a simulator on a Mac: ITP behaviour is the same engine but a real iPhone (with a longer history, content blockers, Private mode) can differ, so S1 of section 12 still needs one run on a real device. The relay itself was not framed.

### 16.10 Spend

Billed sessions: 54 s, 307 s, 2 s (minimum 1 minute each), 65 s, so about 492 billable seconds of 2 GB: 0.137 h x 2 GB x $0.0212 = $0.0058. Active CPU 23.1 s in total (10.2 + 4.6 + 1.2 + 7.1) = 0.0064 h x $0.128 = $0.0008. Ingress/egress 66 MB / 0.6 MB, snapshots (4 x 165 MiB, minutes) negligible. **Total about $0.007**, against the $1 budget. Estimate from provider data, not from a billing read.

### 16.11 Cleanup

`vercel sandbox rm feega-spike-a feega-spike-b`, then `vercel sandbox snapshots rm` on the 4 snapshots these runs made (`snap_Ic7G2ZdTJDQBIx5g8D5R93zgxXK6`, `snap_yWlMDYZ17YMYrIUT2yaAfCP2bJVp`, `snap_AnTWEPSJlNcTAB6rzunZAcADbFln`, `snap_TJ2hbLSE6U2bhEWrxwJKZKgEVOym`). **`sandbox rm` did not delete the snapshots**: they stayed `created` until removed explicitly (listing now shows `deleted`), which is the evidence for `deleteOrphanSnapshots` in the reaper. `vercel sandbox list --all` shows no `feega-spike-*` sandbox. The 18 older sandboxes and their iad1 snapshots on the team predate this work and were not touched. The iPhone 15 simulator was shut down. Nothing was created at team or project level, no billing or Spend Management change, no secret entered a sandbox.

### 16.12 UNVERIFIED items now resolved (section 14)

- 14.4: partly. The simulator says an iframe of a cross-site origin renders but cookies do not persist. Real device still needed.
- 14.6: partly. Resume latency is measured for a small repo (1.4 s to first command, 4.5 s to dev server). Large repo and prewarm effect on phones remain open.
- 14.7: partly. Idle Active CPU floor 1.5%. Data transfer allowance and overage still open (66 MB ingress for an install, relay egress not measured).
- 14.10: package managers: pnpm yes, yarn no, corepack yes. Listener check, sign-in loopback and `$HOME` state not tested.
- 5.1 "snapshots on timeout stop": untested here (only explicit `stop()`); the snapshot on explicit stop is confirmed.
- Still open: 14.1, 14.2, 14.3, 14.5, 14.8 (webhook, S6), 14.9, 14.11 to 14.17.

### 16.13 Changes to the plan

1. **Cookies in an iframe do not work on iPhone Safari.** `relay/src/index.ts` `auth()` sets a visitor cookie and the member shell on `oh.feega.app` frames a `feega.link` origin: on iOS this is third-party and the cookie is dropped (simulator result). The shell path must not depend on a relay cookie in the iframe: pass the visitor token in the iframe URL fragment or by `postMessage`, keep it in memory or `localStorage` (works), or navigate top-level. Add this to 2.2 and to the S1 real-device test. Live links opened top-level are unaffected.
2. **Idle CPU is small, memory is the cost.** A resting dev server uses about 1.5% of a vCPU, so a resting hour costs about $0.044 ($0.0424 memory + $0.002 CPU) against the $0.068 modelled; memory is 95% of it. The levers are wall time: the 5-minute idle window, `MAX_SESSION`, and not running idle sessions. Keep 20% in the table until editing load is measured (the host process and real edits were not in this run). Stop/resume churn is billed at least one minute each (about $0.0007), so it is cheap but not free.
3. **Resume is fast for a small repo**, so the 20 s working goal in 7.8 is far too loose for light projects (measured 4.5 s to a dev server answer); prewarm (7.3) is not justified for them and can stay out of phase 2 until a heavy repo is measured. Re-measure with a real repo of about 1.5 GB in phase 1 before deciding.
4. **Network policy persists across resume**; the saved policy still holds any header value, so the token refresh on resume (5.1) stays, but re-applying the allow list on every resume is not needed. Deny-by-default is enforced at DNS level and `update()` takes about 1 s. A real install needs more hosts than the registry (git hosts, native binary CDNs): expect to extend the allow list per project.
5. **Do not expose ports.** An exposed port is a public, unauthenticated URL with no frame, CORS or CSP protection from the platform. Section 2.1 (host dials out, nothing exposed) stays; if a preview port is ever exposed, the shell must not rely on the platform for access control.
6. **Anonymous visits cannot wake a sandbox at the platform level** (public URL on a stopped sandbox: 410, no wake), and `Sandbox.get` without `resume` is a safe status read. The provider port's "read status first" rule (5.1) is confirmed; use `get({resume:true})` for explicit wake (0.8 s) rather than relying on an incidental `runCommand`.
7. **Bootstrap:** run `corepack enable` (yarn is absent), work in `/vercel`, and handle npm's `allowScripts` warning (decide per project whether postinstall scripts must run). pnpm is present.
8. **Snapshots:** set `keepLastSnapshots: { count: 1, deleteEvicted: true }` from the first create (confirmed necessary: without it every stop adds a 165 MB snapshot with a parent chain), and have the reaper delete snapshots explicitly: `sandbox rm` leaves them.
9. **Stop takes about 3.5 s** (snapshot included), so the 60-second warning (5.4) has plenty of room for the flush and the manifest upload.
10. Remaining phase 0 work: S6 webhook (dashboard), real-device Safari check, a heavy-repo resume measurement, relay `IDLE_MS` behaviour (S5 of section 12), and `activeCpu` under real editing.

## 17. Fast start (2026-12-06)

Measured on real sandboxes in `fra1`, seconds from the start of `open` to `share live` (the moment the status poll sends the member to the editor). Same harness before and after, host from the repo branch for the after column of traidue and Next.

| App | Cold before | Cold after | Warm before | Warm after |
|---|---|---|---|---|
| Vite (vue-crash-2024) | 9.6 | 6.7 | 5.6 | 4.7 |
| Next (app-router-playground) | 26.8 | 17.3 | 14.9 | 7.0 |
| traidue (SvelteKit) | failed (share gave up at about 58) | 13.9 | failed | 9.8 |

Findings, in order of weight:

- **The host gated the share on the first page compile.** `replyOf` after the dev server listened, then `appStateOf` in the share, each waited 5 s for a page that a heavy app needs 30 s to compile. Both now wait 1.5 s (`READY_STATUS_MS`, `TIMEOUT_MS`). The sandbox pins a host version, so this reaches production with the next host release and a rebuilt base snapshot. The first page of traidue still takes 28 to 30 s after the editor is ready (22 s on 2 vCPU with the old host, no better on 4 vCPU): it is one thread of Vite SSR work.
- **2 vCPU / 4 GB** (`limits.ts`): Next cold 25.6 to 20.3 s, warm 14.8 to 11.0 s. 4 vCPU gave nothing more for traidue. Memory is billed provisioned: 0.0848 USD per hour instead of 0.0424. Active CPU is billed by use, unchanged per second. The worst-case booking of a running session doubles (0.34 USD per hour).
- **Base snapshot** (`SANDBOX_BASE_SNAPSHOT_ID`, built by `npm run sandbox:base` with a pinned `SANDBOX_HOST_PACKAGE=feega@x.y.z`): Node 24 image plus corepack, bun and the host. It saves the bun install (3 s for a bun repo) and the host install when it is slower than the repo fetch. A missing snapshot (404) falls back to the image, and a host spec that differs from the marker in `/vercel/feegahost/.package` reinstalls. About 250 MB, 0.02 USD per month.
- **Overlap:** the host install runs while the repo tarball downloads; `wake` runs the share lookup beside the provider wake, and `create` the same; `retarget` runs beside the host start.
- **Per-project warm snapshot:** already the persistent sandbox (`persistent: true`, `keepLastSnapshots: { count: 1, deleteEvicted: true }`, `snapshot_bytes` booked on stop, 7 day delete). Each project snapshot is 180 to 460 MB, 0.015 to 0.04 USD per month. A second, keyed copy would duplicate it.
- **Page prewarm: measured and dropped.** Requesting the page when its address appears in the log finished at the same time as the visitor's own request (traidue 41.97 s against 43.9 s): the host already requests the page at that moment, and the compile is the cost.
- **Status poll** is 1.5 s while the sandbox boots (was 4 s), so the editor opens within 1.5 s of being ready.
