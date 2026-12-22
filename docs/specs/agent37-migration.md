# Agent37 as a second sandbox provider

Status 2026-12-22: prepared, off. Default stays Vercel. Facts and quotes: `docs/research/sandbox-providers-2026-12.md`. Code: `src/lib/server/cloud-sandbox/agent37-provider.ts`, `routed-provider.ts`.

## Verdict on safety

Not safe to switch on today, for two reasons that are ours to fix and one that only the trial can settle.

1. **Private repos: handled by a ticket, not by a header.** Agent37 cannot add a header to an outbound request, so the brokered GitHub token cannot be reproduced and the adapter refuses a credentialed policy. The sandbox instead fetches the archive from our route with a one-use ticket; see the GitHub token section. Built, untested against real GitHub.
2. **Isolation is the full VM, never the default type.** The default type "runs under gVisor" on "shared host resources". Users run untrusted code, so the adapter creates `type: "vm"` only (2.5x compute, $0.0162 an hour with our disk). The hypervisor is not named and "shared host cores" is stated: unverified until the trial.
3. **The platform has no deadline.** "The platform never stops an instance on its own." Vercel kills a sandbox at its timeout even if our reaper is down. Agent37 does not. The replacement is the idle timer fed by our own keep-alive (below) plus a wallet with automatic top-up off.

Also weighed: five incidents in the 11 days to 2026-12-22, one of 3 h 24 min ("Some sandboxes are unreachable"), no uptime promise in the terms, liability capped at $100 or twelve months of fees, and a clause against reselling "bare access" that needs a written answer from them before credits pay for machine hours.

## Gap table

`SandboxProvider` method by method, then the guarantees our code leans on.

| Port method or guarantee | Vercel today | Agent37 | Hole | How we close it |
|---|---|---|---|---|
| `view(name)` | `Sandbox.get({name})` | Ids are server-made, names are labels, `GET /instances` has no filter | name to id lookup | In-process cache, else list and match `name`. One list call per cold lookup. Pagination undocumented: trial item 15. |
| `create(spec)` | `timeout`, `tags`, `networkPolicy`, `persistent: false`, snapshot source | `template`, `type`, `metadata`, `network`, `auto_sleep`; synchronous, `Idempotency-Key` | no `timeout`, no `tags` | Deadline and tags go into `metadata`; `Idempotency-Key` is the sandbox name; template replaces the base snapshot, with fallback to `agent37-base` on 404 |
| `stop(name)` | `box.stop()` snapshots nothing | `POST /stop`, `409 try_again` during a sleep checkpoint | race with idle sleep | `sleeping` counts as stopped (disk only), so we never stop a sleeper |
| `remove(name)` | delete plus orphan snapshots | `DELETE`, 404 once | none | Same, quiet on 404 |
| `extend(name, ms)` | `extendTimeout` | none | no hard deadline | Deadline in metadata, plus an `exec true` which "counts as activity" and resets the idle timer. Our reaper calls it every lease renewal. If the reaper dies the instance sleeps after `idle_timeout_seconds` (300 minimum, same as `SANDBOX_TIMEOUT_MS`) and bills disk only |
| `retarget(name, policy)` | `update({networkPolicy})` | `PATCH network`, "within seconds" | only allow-all, deny-all, allow lists | Maps deny-all and allow-all; a policy with a credential is refused |
| `run(name, cmd)` | `runCommand` with env, cwd, detached | `exec`: `command`, `user`, `background`, no env, no cwd | env and cwd | Built into the shell line: `cd dir && exec env K='v' cmd` with quoting. Detached is `background: true`. Env visible in `/proc/<pid>/environ` to the sandbox user, same as on Vercel |
| `write(name, path, bytes)` | `writeFiles` | none on `agent37-base`; exec body 1 MB, argument limit 128 KB | large files | 60 KB chunks as base64 over exec. The 5 MB host tarball is 84 calls (trial item 9 times it). Better: `curl` from a signed URL of ours |
| `snapshotBytes(name)` | sum of snapshot sizes | disk is reserved while the instance exists | none | Reserved disk (10 GB) |
| `sessions(name)` | `listSessions`: duration, active CPU, ingress, egress, stop reason | `GET /events` on the billed minute, `GET /usage` within two hours | no active CPU, no bytes, no stop reason | One session per instance from events; `activeCpuMs`, bytes and reason are null. Cost is awake time, so no CPU is needed to book it (`cost.ts`) |
| `snapshots()`, `dropSnapshot()` | list and delete | snapshots are templates | none, we make none | Returns `[]`; drop throws |
| `tagged(tags)`, `all()` | tag filter | no tags, no filter | client-side filter | List all, filter on `metadata` |
| Network deny ranges | `subnets.deny` of 5 ranges | "Private ranges stay blocked" | 169.254/16, 100.64/10, 127/8 not named | Trial item: all six probes must be refused. If any answers, the answer is no |
| Brokered GitHub header | `transform.headers` on two hosts, exact path | none | **cannot be reproduced** | Staged tarball, below |
| Time limit | provider kills at deadline | none | no kill | Idle sleep plus keep-alive, reaper `Overdue` verdict, wallet cap |
| Active CPU measurement | measured | not exposed, not billed | anomaly checks on CPU | `metrics` gives per-minute cores for 14 days; the anomaly job can read it later. Not needed for cost |
| Snapshots, resume | base snapshot per project | template from `POST /snapshot` | none | Not used: files live in git, as today (`persistent: false`) |
| Abuse checks | ingress and egress bytes, stop reason | none | no byte counters | Egress is free to us, so cost abuse is zero; keep cost and duration anomalies; add `metrics` for CPU abuse (mining is banned by their terms and caught by their side) |
| Stop on idle | our reaper | our reaper, plus their idle timer as backstop | none | `auto_sleep: true` is the backstop |
| Region, GDPR | `fra1` | `eu`: France or UK, VM only | control plane in US | Default `eu`. DPA covers it. Say "France or the United Kingdom" in the privacy page |
| Spend cap | our caps in `caps.ts` | wallet | caps use Vercel rates for running sessions | `runningCost` stays at the Vercel worst case: it over-estimates Agent37, so caps err safe |

## The GitHub token

Today the sandbox runs `curl https://api.github.com/repos/<repo>/tarball/<sha>` with no credentials and the platform adds `Authorization` on that one path. Agent37 offers no such thing and the token must not enter the sandbox (not as env, not as a git credential, not in `.netrc`).

Built, off by default: **a tarball behind a single-use ticket.** It runs only when the provider setting is `agent37`; with Vercel nothing changes.

1. When a sandbox opens on Agent37, the server mints a ticket (`tarball-ticket.ts`): 32 random bytes, bound to one org, one repo and one sha, valid 10 minutes. Only the SHA-256 hash is stored (`cloud_tarball_tickets`, migration below). The plain ticket goes once into the bootstrap script.
2. The script runs `curl -H "Authorization: Bearer <ticket>" "<origin>/api/v1/cloud/sandbox/tarball?repo=<repo>&sha=<sha>"` in place of the `api.github.com` line (`bootstrap.ts`, `archive`).
3. The route (`tarball-route.ts`) spends the ticket with one atomic `update ... where used_at is null returning`, then checks expiry, repo and sha. Any refusal answers a fixed JSON code; a wrong repo or sha still spends the ticket. It never contacts GitHub on a refusal.
4. With a valid ticket the route takes the org's GitHub App token on the server (`hubForOrg`, same path as site edit), calls `GET api.github.com/repos/<repo>/tarball/<sha>` with `redirect: manual`, then fetches the `Location` without our token and pipes the body unbuffered. No log line carries a token; a test asserts it across responses and `console`.
5. The network policy of the sandbox carries no credential (`brokeringOf` is null when an archive route exists), so `CannotBroker` stays as the seatbelt. Network is `allow-all` with the private ranges denied.

**Big repos.** Facts, from the docs read 2026-12-22:
- Vercel: "Function responses are limited to 4.5 MB, except for streamed responses", which "isn't subject to the limit". Streaming does not extend the duration: Fluid compute, 300 s default, 800 s maximum on Pro (`maxDuration: 800` is set on the route), 1800 s beta. So the real ceiling is bytes per second times 800 s, not bytes. Not measured: a measurement needs a deployed function and a real private repo, which the rules forbid. The trial step below measures it.
- GitHub: the `tarball` endpoint answers a redirect; for private repos "these links are temporary and expire after five minutes" (REST docs, download a repository archive). The docs do not say what the link carries. Observed behaviour, not documented: the `codeload.github.com` URL carries a `?token=` query parameter, so it is a bearer credential for that one archive for five minutes. It is not our App token and it is scoped to that archive.
- Design past the limit: the route reads `content-length` of the archive; above `STREAM_MAX_BYTES` (500 MB) it answers `302` to that short link instead of streaming, so the sandbox downloads from GitHub directly. What enters the sandbox then is a five-minute single-archive link, never the App token. Redirecting always would also work and would save function time and Vercel bandwidth, at the price of that derived credential entering every sandbox; streaming stays the default so the sandbox never holds one unless the repo is large. Confirm the `?token=` behaviour and the five minutes in the trial before relying on the redirect.
- `curl -L` drops the `Authorization` header on a cross-host redirect, so our ticket is not sent to codeload.

The ticket in the script is visible to the sandbox user. It is single use, ten minutes, one repo and one sha, and the repo it opens is the one the user is already opening, so a leaked ticket reads the same archive once.

Rejected: writing the tarball through exec (1 MB body, 128 KB argument), a deploy key or token in the sandbox (user code can read it), an Agent37 public port (the token would sit in the sandbox).

### How work leaves the sandbox

Today it does not leave by a push. In `bootstrap.ts` the sandbox runs `git init` and `git remote add origin https://github.com/<repo>.git` with no credential, and the Vercel brokered policy allows only `GET` of the tarball on `api.github.com` and `codeload.github.com`. The host's pull-request ending (`git push` then `gh pr create`, `git-edit-trees.ts`) therefore fails there with "gh signed out" or a git auth error; it works only on a laptop that has its own login. Files stay in git inside the sandbox, which is why `stopSandbox` refuses to stop a dirty one.

If a push is wanted from a sandbox, the same rule applies on both providers: the credential stays on our server. Design, not built: the host sends the changed files to a route (same shape as the project save route), which commits a `feega/` branch and opens the pull request with the org's App token through `commitFiles` (already used by site edit). The sandbox calls the route with a ticket of the same kind (one use, one repo, short). Agent37 needs nothing special for that, since the call is an ordinary outbound HTTPS request. Agent37 cannot inject a push credential into `git`, so a `git push` from inside is not possible under this rule on either provider.


## What is built

- `ProviderKind` enum; `SANDBOX_PROVIDER=vercel|agent37`, default Vercel. `AGENT37_API_KEY`, `AGENT37_REGION` (`eu` default, `us`, `ap-south`). Availability needs the key of the chosen provider.
- Tarball ticket and route (`tarball-ticket.ts`, `tarball-route.ts`, `tarball-live.ts`, route `/api/v1/cloud/sandbox/tarball`), wired only when the setting is `agent37` (`deps.ts`, `archive`). `SANDBOX_ARCHIVE_ORIGIN` overrides the origin the sandbox calls (default `https://oh.feega.app`).
- `agent37Provider` against the documented API, tested on a stateful fake (`testing/fake-agent37.ts`) whose shapes are copied from the docs.
- `routedProvider`: calls go to the provider recorded on the row (`cloud_sandboxes.provider`, which exists), new sandboxes go to the setting, orphans are removed on every provider, listings merge. `Deps.kind` writes the provider on insert and re-records it when a stopped project is reopened on another provider.
- `cost.ts`: one `RATES` table by provider; `hourMicros(kind, cpuShare)`; `bookSession(..., kind)`. Agent37 books wall time and is never a worst case once the duration is known.
- `scripts/agent37-trial.ts`: the founder's trial.

## The wallet is one pot

Automatic top-up off makes the wallet a hard cap, and it is one wallet for all customers: when it empties, every running instance and every new create fails at once. That is the largest single failure of this move.

- **Alert level.** Two thresholds, both from `GET /usage` and the balance on the billing page, checked by the reaper cron: warn at 5 days of the trailing 7-day average spend, page at 2 days. The value to size from is the cost table below: at 100 concurrent hours a day the standard session is about 16 cents a day per concurrent session. The thresholds are derived from the average, never fixed in dollars, so growth moves them.
- **Who is told.** The founder, by email, from the reaper, once per threshold crossing, never per tick.
- **Top-up.** Manual, from the dashboard, until Agent37 confirms in writing what happens at zero (the trial email asks). Do not turn on automatic top-up before that answer: without a cap it is an open spend.
- **What users see.** Below the page threshold, nothing. At zero or on `402`/`503` from create: opening shows "Cloud is out of capacity, try again in a few minutes" and the opening is not charged to the customer's allowance (the session is never booked). Running sandboxes: the editor shows the existing disconnected banner, files are in git and in the instance's backup, and `stopSandbox` keeps refusing to stop a dirty one. The error code returned by the adapter on an empty wallet is unknown; it is a trial item.
- **Not built.** The alert and the user-facing message need the wallet endpoint shape, which Agent37 does not document. They are the first thing to build after the trial, and the switch-on checklist has them as a gate.

## Migration to apply before the switch (not applied)

`cloud_sandboxes.provider` has `check (provider in ('vercel'))` (`supabase/migrations/20261205120000_cloud_sandboxes.sql`). Writing `agent37` fails until it is relaxed. Proposed file, not added to `supabase/migrations`:

```sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.cloud_sandboxes drop constraint if exists cloud_sandboxes_provider_check;
alter table public.cloud_sandboxes
  add constraint cloud_sandboxes_provider_check check (provider in ('vercel', 'agent37')) not valid;
alter table public.cloud_sandboxes validate constraint cloud_sandboxes_provider_check;

commit;
```

The constraint name is the Postgres default for an inline column check; confirm it with `\d public.cloud_sandboxes` before applying. Run `node scripts/schema-drift-check.mjs` after.

### Tarball ticket table (not applied)

```sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_tarball_tickets (
  hash text primary key check (char_length(hash) = 64),
  org_id uuid not null references public.orgs (id) on delete cascade,
  repo text not null check (char_length(repo) <= 200),
  sha text not null check (sha ~ '^[0-9a-f]{6,64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists cloud_tarball_tickets_expires_idx on public.cloud_tarball_tickets (expires_at);

alter table public.cloud_tarball_tickets enable row level security;

commit;
```

No policy is created: the authenticated role reads and writes nothing, and only the server (service role, declared in `service-role-uses.ts` under `sandboxDb`) touches the table. A row holds a hash, never the ticket. Expired rows are dead weight; delete rows older than a day from the reaper in a later change, or by hand.

## Moving a project from Vercel to Agent37 with no lost file

Files of a project live in git, not on the provider: Vercel sandboxes are `persistent: false` and `stopSandbox` refuses to stop one with unsaved changes (`StopResult.Unsaved`, `UnsavedChanges`). So the move is the existing path:

1. Flip `SANDBOX_PROVIDER=agent37`. Running sandboxes stay on Vercel (their row says so) and finish their session.
2. At the next stop, the unsaved-changes gate decides: dirty means the user saves or discards first. Nothing is stopped dirty.
3. At the next open of a stopped project, `create` removes the Vercel box (routed by the old row), records `provider = agent37`, creates the instance from the same commit, and the bootstrap rebuilds dependencies and re-seeds `.env` from the project env store.
4. Rollback is the same in reverse: set the variable back; each project returns to Vercel at its next open.

Only gitignored files that are not env files are lost, as they already are on every reopen today (build output, local databases, uploads). Migrating a live session between providers is not supported and not needed.

## Switch-on checklist

1. Trial passes (below), with a written answer from Agent37 on resale.
2. Tarball route built and tested; the trial streams one real private repo through it and one large one, and confirms the codeload link carries a token for five minutes.
3. Both migrations applied: the provider check and the ticket table.
4. Dedicated Agent37 workspace for production, automatic top-up off, balance a few days of expected spend.
5. Wallet alert built (5 and 2 days of average spend) and the empty-wallet message shown to users.
6. `SANDBOX_PROVIDER=agent37` for one org in `SANDBOX_ORG_IDS` first.

## Costs of an hour at 2 vCPU and 4 GB, with a 10 GB state disk

USD, tax excluded, from `hourMicros` (tested) and the published rates. Credits assume 1 credit = 1 cent and USD 1 = EUR 1: exchange rate, VAT and margin belong to the charging code.

| Machine | USD per hour | Credits per hour | 176 active hours a month | Parked (10 GB disk) per month |
|---|---|---|---|---|
| Vercel at 25% CPU | 0.1488 | 14.9 | 26.2 | 0.80 (snapshot) |
| Vercel at 100% CPU | 0.3408 | 34.1 | 60.0 | 0.80 |
| Agent37 shared (standard) | 0.00712 | 0.71 | 1.86 | 0.80 |
| Agent37 full VM (what the adapter creates) | 0.01616 | 1.62 | 3.45 | 0.80 |

Agent37 bills awake time at the full rate whatever the CPU does, asleep or stopped at the disk rate. A session left awake all month is $11.80 for the VM. Vercel at 100% is 21 times the Agent37 VM per hour; at 25% it is 9 times. Per-minute metering on both; Vercel has a one minute memory minimum.

## The founder's trial

You do these; Claude never creates the account or reads the key.

1. Create an account at https://www.agent37.com/dashboard/cloud (sign up, verify email). Use a work address, a separate workspace for Feega.
2. Billing page, add a card. The $5 starter credit arrives "once a card is on file". Do not top up yet. Leave automatic top-up off.
3. API keys page (https://www.agent37.com/dashboard/cloud/api-keys): create a key named `feega-trial`, expiry date in 7 days, IP allowlist your own address. The key is shown once; put it in your shell only: `export AGENT37_API_KEY=sk_live_...`. Never paste it in a chat, a file or the repo.
4. Email `info@agent37.com` (terms contact) or `vishnu@agent37.com` with these questions: may Feega sell machine hours as credits (clause on resale); which hypervisor runs a `vm`, and do VMs of different customers share a host; is 169.254.0.0/16 blocked; is there a way to inject a request header; the cause of the incidents of Dec 20 and 21 and any SLA; whether `GET /instances` paginates.
5. From the repo root, run the trial. It prints its spending cap first and asks nothing:
   - quick: `FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx vite-node scripts/agent37-trial.ts`
   - with the 6 minute idle check: append `--slow`
6. Read the final lines. The script deletes every instance and template it made, also on Ctrl-C, and prints the wallet before and after. Check https://www.agent37.com/dashboard/cloud afterwards that no `feega-trial-*` instance is left. Compute shows in `GET /v1/usage` within two hours: compare it with the estimate.
7. Only after the route is deployed to dev with the ticket table applied (a human step): open one private project on a test org with the setting on `agent37`, and note the time to first byte and total time of the tarball step in the boot log, once for a small repo and once for a repo over 100 MB. Check the sandbox log shows no token, and that a second `curl` with the same ticket answers 401.
8. Add to the email: what exactly happens to running instances and to create when the wallet reaches zero (status code, grace), whether the wallet has a low-balance alert or webhook, and which of France or the UK an `eu` instance lands in.

Spend: at most 3 VMs (2 vCPU, 4 GB, 10 GB) for 12 minutes, 25 with `--slow`: about $0.01 and $0.03, hard ceiling printed as $0.20. The run stops itself after its time limit.

What the script checks: full VM and shape; the key absent from the machine; six address probes refused (metadata, three private ranges, CGNAT, the host gateway) and a second instance of the same workspace refused; the public internet open; allow list, deny-all and the absence of header injection; a 5 MB write by exec with matching hash and its time; preview URL with key, anonymous and signed link; stop and start keep files and drop processes; events and metrics answer; an instance from a snapshot holds the files; with `--slow`, the idle timer ignores outbound traffic and background processes and exec wakes a sleeper with its process alive.

Not scripted, to do by hand: a WebSocket through a preview URL and a long-lived outbound socket (run `npx feega host` in an instance, open the project in the web editor); behaviour on the status-page incidents; hypervisor identity.

**Results that mean no.**

- Any address probe answers with an HTTP code (anything but `000`), above all `169.254.169.254` or the peer instance.
- The key, or any `sk_live_` string, is found inside the instance.
- The 5 MB write fails or the hash differs, or takes more than a few minutes.
- Preview URL answers 200 without a credential.
- `deny-all` or an allow list does not cut the network within seconds.
- With `--slow`: the instance does not sleep after outbound traffic only (then the safety net is gone) or sleeps while we send `exec true` (then `extend` does not keep a live session).
- A stopped instance loses its files.
- Agent37 refuses the resale use, or will not name its isolation.
- Spent amount more than 3 times the estimate.

## Not documented by Agent37

Hypervisor and host sharing between customers; whether 169.254.0.0/16, 100.64.0.0/10 and 127.0.0.0/8 are in "private ranges"; header injection (absent); pagination and filters of `GET /instances`; limits on metadata size and value types; any uptime commitment; general API rate limits; per-session cost and network byte counters; the retry policy of webhooks; whether a VM sleep and wake keeps an open outbound WebSocket alive; the content of the Trust Center and SOC 2 report; ownership and funding of the company.
