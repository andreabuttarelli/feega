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

- `ProviderKind` enum; `SANDBOX_PROVIDER=vercel|agent37`, default Vercel. `AGENT37_API_KEY`, `AGENT37_REGION` (`eu` default, `us`, `ap-south`), `AGENT37_TEMPLATE` (the base template, default `agent37-base`, which cannot run bootstrap: see "Trial of 2026-12-23"). `SANDBOX_BASE_SNAPSHOT_ID` is a Vercel snapshot id and is never sent to Agent37. Availability needs the key of the chosen provider.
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

## Saving the work out (both providers)

### What a person can do today, from the code

- The files live only in the machine. Bootstrap extracts the tarball, runs `git init` (no commit) and `git remote add origin` with no credential; the Vercel policy lets the machine only `GET` the tarball. Nothing in `src/lib/server/cloud-sandbox` writes to GitHub.
- Pull request: the host's pull-request ending (`git push`, `gh pr create`, `git-edit-trees.ts`) needs a `gh` login and a git credential the machine does not have. Words on screen from the host: "The GitHub CLI is not signed in. Run `gh auth login`, then try again." or "The GitHub CLI (gh) is not installed...". Not verified on a running machine; read from the code.
- Stop: `unsaved_changes` (409) when files newer than the baseline exist and the cause is the person, idle, overdue or swap. The page says, on leaving: "Your changes in this session are not saved. If you leave, they are lost." and on reboot: "...your changes that are not saved are lost."
- Expiry, cap, restop, stray and "stop anyway" stop the machine whatever it holds (`DISCARD_OF`). The work is gone.
- After a stop or the reaper nothing of the files is kept: Vercel sandboxes are not persistent, only the base snapshot is kept, and reopening runs `create` from the base and the default branch head. After 7 days idle the row itself is deleted. After 30 days there is nothing more to lose or find.
- Publish and download are not reachable from a machine; the old in-browser Cloud project has its own save (`commitFiles`, `feega/<id>` pull request), not connected to machines.

### Built (off by default, `deps.saveOut` unset)

- `save-out.ts`: commits a `feega/<project>-<yyyymmdd>-<4 hex>` branch from the base sha through the Git data API with the org's token, only on the server. Added, edited, deleted, renamed (delete plus add), binary (base64 blobs), executable bit, symlinks. Never the default branch, never a branch that is not `feega/`, `force: false` on every branch update. Plain messages for: no write permission, protected branch, branch moved, too big, nothing to save. A pull request only when asked, against the default branch; if it fails the branch is kept and the message says so.
- `collect.ts`: reads what changed from inside the machine with `exec` only: `git add -A` excluding generated folders (so `.gitignore` is honoured), `git ls-files -s` compared to the base commit tree, content by blob sha in 340 KB base64 chunks (Agent37 caps stdout at 512 KB). Files over 25 MB are listed and nothing is sent. Submodules skipped.
- `secrets.ts`: `.env*` (not `.env.example`), key files, and content that looks like a private key, a GitHub token, an AWS key or a live Stripe key are held back and named, never quoted.
- `github-write.ts`: the real GitHub adapter, with the status mapping tested against a fake. Not exercised against GitHub.
- `autosave.ts`: the timing and the tick. One save at a time per project. `QUIET_MS` 60 s, `MAX_GAP_MS` 300 s, `TICK_MS` 60 s, backoff 30 s doubling to 10 min, a warning after 3 failures. Nothing is sent when the tree sha matches the last save.
- `stopSandbox`: with `deps.saveOut` set, user, idle, overdue, swap, expiry and cap save first and the machine is not stopped if the save fails. "Stop anyway", restop and stray do not save.

### Autosave target: a hidden ref, then the visible branch

Question: does a push of an autosave start the user's CI or deploy builds?
- Docs read 2026-12-22 (events that trigger workflows, `push`): the event runs "when you push a commit or tag"; branch and tag filters exist. The page says nothing about other ref types, so GitHub does not guarantee either way for `refs/feega/...`. It also has no text on skip markers on that page.
- Not guaranteed by any doc found: whether a ref outside `refs/heads` and `refs/tags` created through the API fires the `push` webhook (Vercel and Netlify build from webhooks and from the branch list), whether `refs/feega/*` is fetched or listed by them, and whether `[skip ci]` is honoured by anything except GitHub Actions (to be confirmed in the GitHub docs page "Skipping workflow runs"; Vercel and Netlify have their own markers).
- Choice made: autosaves go to `refs/feega/autosave/<project>`, moved forward with a single commit on the base sha (force allowed on that namespace only, `moveRef`), and the commit message carries `[skip ci]` as insurance. The visible `feega/<readable>` branch is written only on the person's save, a pull request request, or a stop. That costs a user nothing unless a platform reacts to custom refs, which needs a trial on a throwaway repo with Actions, Vercel and Netlify attached: create a ref, update it ten times, count runs and builds.
- Finding the work: the status field and the page link to the autosave commit (`/commit/<sha>`), which renders without a branch. History stays clean by construction: one commit on the base is rewritten, never a chain. Old autosave refs are removed by the reaper when the project's visible branch was merged (the commit is an ancestor of the default branch) or after 30 days without a save; never while the ref's tree differs from the last visible save and no pull request merged it. Not built.

### Reopening, and the figure

- Reopening resolves the start sha as `resumeShaOf(saved, defaultHead)`: the last autosave commit, otherwise the default branch head. The diff base stays the original base sha, so the restored edits still show as changes. Not wired into `openHandler` yet.
- Test: edit, no click, machine killed, reopen. With a one minute cron, work is lost for at most `QUIET_MS + 2 * TICK_MS` (3 minutes) after the person pauses, and at most `MAX_GAP_MS + TICK_MS` (6 minutes) while typing goes on; both asserted in `autosave.test.ts` against fakes. In production the reaper cron runs every 5 minutes, so the autosave tick needs its own per-minute cron (`/api/v1/cloud/sandbox/autosave`, a `vercel.json` entry, proposed, not added) or the figures become 7 and 10 minutes.

### Where the copy goes without GitHub

No GitHub connection or no write permission: the same collected changes go to a private bucket `cloud-work-archives` as one tar.gz per save, key `<org>/<project>/<timestamp>.tar.gz`, deleted after 14 days (proposed), readable only by org editors through a signed link. Chosen over a provider snapshot because a snapshot is tied to one provider, is dropped by the reaper after a day (`SNAPSHOT_GRACE_MS`) and cannot be handed to the person. Not built.

### The red bar (design, not built)

One full-width notice at the top of the Cloud editor, red background, white text, no side border, one line, one button, reusing the existing notice bar of the Cloud client (`showNotice` in `src/lib/cloud/client/app.ts`). Shown only on a Feega Cloud machine, never on a local project.
- Not connected: "GitHub isn't connected. Your work isn't saved outside this machine." with "Connect GitHub".
- Connected without write permission: "Feega can't write to this repository." with "Allow access".
- Three failures in a row: "Not saved since 14:32." with "Try again".
- If the private copy is kept, the text adds "A private copy is kept for 14 days."
- It cannot be dismissed while the risk is real and goes away when a save works, giving way to "Saved to GitHub, 2 min ago" with the branch or commit link. Visitors of a shared session see the text without the button. The state is the `SavedWork` row (`autosave.failures`, `lastError`, `held`, `lastSha`) read through the status route, so the phone and the cloud page show the same.
- Until GitHub's installation callback is fixed (the setting only the founder can change), a person who installs the App returns to localhost: a dead page, with the install done. They have to come back to the project by hand and press "Try again".

### Migration proposed, not applied

```sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_saved_work (
  project_id uuid primary key references public.team_projects (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  base_sha text not null check (base_sha ~ '^[0-9a-f]{6,64}$'),
  autosave_ref text not null,
  last_sha text,
  visible_branch text check (visible_branch like 'feega/%'),
  visible_sha text,
  pull_url text,
  saved_at timestamptz,
  state jsonb not null default '{}'::jsonb,
  held jsonb not null default '[]'::jsonb,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.cloud_saved_work enable row level security;

create policy cloud_saved_work_read on public.cloud_saved_work for select
  using (org_id in (select public.auth_org_ids()));

commit;
```

The server writes it with the service role (same entry as the sandbox ledger, to be declared when the adapter is written). `state` holds the `Autosave` timing record.

### Wired, behind `SANDBOX_SAVE_OUT=1` (unset by default)

- `deps.saved` (`saved-db.ts`, table `cloud_saved_work`, migration `20261222140000_cloud_saved_work.sql`, not applied; a missing table reads as "nothing saved" and writes nothing), `deps.github`, `deps.saveOut`.
- `POST /api/cloud/sandbox/save {project, pull?}`: the editor's save and pull-request buttons; role Edit, repo and base taken from the sandbox row.
- `openHandler` reopens from `saved.lastSha` and keeps `saved.baseSha` as the diff base.
- Autosave trigger, chosen: a cron every minute (`/api/v1/cloud/sandbox/autosave`, route present, not yet in `vercel.json`: step 8 of the checklist) plus the reaper's 5-minute run as the safety net. With the setting off, the handler returns before any database call: 1440 invocations a day of a few milliseconds. With it on and no machine running: one query per tick. With machines: one `exec` (`git write-tree`) per machine per minute, and a save only when the tree changed. A host inside the machine telling the server would remove the polling but ships with the extension and `npx` release, so it is left for later; the cron stays as the net either way. Figures: at most 3 minutes lost after a pause, 6 minutes while typing; if only the reaper ran, 7 and 10.
- Trial script for the hidden ref and CI: `bash scripts/autosave-ref-trial.sh` is a dry run; `--yes` creates a private repo in the caller's GitHub account, so it needs the person's approval.

### Built since, still behind the same switch

- Backstop (`backstop.ts`): GitHub, then the private copy (`copy.ts`, bucket `cloud-work-archives`, 14 days), then the machine stays on and the creator is emailed once; six hours past the limit (`OVERRUN_LIMIT_MS`) one last copy is tried, then it stops and says the work may be lost.
- `POST /api/cloud/sandbox/copy` (org editors): signed link, the download is recorded.
- Clean-up (`clean-saved.ts`, `clean-live.ts`, hourly window of the reaper): autosave ref deleted once its commit is on the default branch; a copy goes when downloaded or merged; an unclaimed copy is kept past 14 days, announced by email with the exact deletion date, warned again a week before day 60, and removed only after both warnings and a week after the second.
- Status carries `saved` and `bar`; the cloud page and the editor (`CloudSaveBar.svelte`) draw them. In a cloud machine the editor's Save goes through `POST /api/cloud/sandbox/save` (`cloud-save.ts`), never `git push`.
- A stop that would lose work answers 409 with the number of files and the sentence to show.

### Not built

- No stop button on the cloud page or in the editor consumes the 409 yet, so "Stop anyway" with the file count exists only as the API answer.
- The editor's pull-request button still uses `gh`; only Save is rerouted.
- The editor's bar and the Save wiring were not run in a browser.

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

Do it in this order. Each step names how to check it and how to go back.

1. **Trial passes** (section "The founder's trial"), with a written answer from Agent37 on resale. Check: the trial script reports all green. Back: nothing is changed yet.
2. **Migrations**, applied one at a time (each sets `lock_timeout` and `statement_timeout`; check `pg_stat_activity` first), then `node scripts/schema-drift-check.mjs`:
   1. the provider check relaxed (`agent37`) and 2. the ticket table `cloud_tarball_tickets`, both in one idempotent file, `docs/runbooks/agent37-switch-on.sql` (tested on the Postgres harness, `agent37-switch-on-sql.test.ts`; the two blocks below are the same text);
   3. `20261222140000_cloud_saved_work.sql` (table and the private bucket `cloud-work-archives`);
   4. `20261222150000_cloud_saved_work_alert.sql`;
   5. `20261222160000_cloud_saved_work_copy_state.sql`;
   6. `20261222170000_cloud_saved_work_warned.sql`;
   7. the credits migrations, in this order: `20261220120000_feega_ai_credits.sql`, `20261222145000_feega_ai_credit_holds.sql`, `20261223120000_feega_monthly_credits.sql`, `20261223130000_feega_addon_subscriptions.sql`, `20261223140000_feega_machine_charges.sql`, `20261224100000_credits_by_period.sql`, `20261224110000_store_credits_by_period.sql`.
   Back: the new tables and columns are unused while the variables below are unset; do not drop them.
3. **Bucket**: confirm `cloud-work-archives` exists and is private (Supabase dashboard, Storage). Check: an unsigned URL answers 400/403.
4. **Agent37 workspace**: dedicated for production, automatic top-up off, a balance of a few days of expected spend.
5. **Wallet alert** (5 and 2 days of average spend) and the empty-wallet message shown to users.
6. **GitHub App**: callback `https://oh.feega.app/api/cloud/github/callback`; permissions Contents and Pull requests write; drop Workflows. Run the CI trial: `bash scripts/autosave-ref-trial.sh` (dry run), then with `--yes` only after the person approves it (it creates a private repo in their account).
7. **Variables**, in this order, in Vercel (Production):
   1. `SANDBOX_ARCHIVE_ORIGIN` if the tarball route is not on `https://oh.feega.app`;
   2. `SANDBOX_SAVE_OUT=1`;
   3. `AGENT37_API_KEY`, `AGENT37_REGION=eu`, `AGENT37_TEMPLATE=feega-base-0-9-1` (rebuild it for each feega release, below);
   4. `SANDBOX_PROVIDER=agent37` and `SANDBOX_ORG_IDS=<one org>` last.
8. **Cron**: add to `vercel.json` `{"path": "/api/v1/cloud/sandbox/autosave", "schedule": "* * * * *"}` (it was taken out so 1,440 useless calls a day are not made). The reaper (every 5 minutes) also autosaves and runs the clean-up in the first five minutes of each hour.
9. **Credits and machine billing**, only after step 10 passes, so machines are never billed before saving works. Full text: `docs/runbooks/ai-credits-rollout.md`.
   1. Stripe on test first: `STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup-prices.mjs`; a live key needs `--live`. Set the printed price ids.
   2. Set `FEEGA_AI_ENABLED=1` in Vercel (Production). Machine charging also needs the migration `20261223140000_feega_machine_charges.sql` applied.
   3. Check: buy a plan on test and see the credits land; open a machine and see machine use on the credits page within five minutes; take a test org to zero and see the notice with the stop time in local time, then the machine saving out and sleeping after an hour.
   4. Go back: unset `FEEGA_AI_ENABLED` and redeploy. The page returns to the old one, charging and the stop end. Never roll applied migrations back.
10. **Check with the real case** on a test org: edit, wait three minutes, kill the machine, reopen; the edit is there. Disconnect GitHub: the red bar appears and a private copy is made. Download it.
11. **Go back**: unset `SANDBOX_PROVIDER` (projects return to Vercel at their next open), unset `SANDBOX_SAVE_OUT` (saving stops, existing rows stay), remove the autosave cron. Copies in the bucket stay until their rule removes them (14 days, 60 if unclaimed).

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
9. Image check: done on 2026-12-23. `agent37-base` has no `/vercel`, no `sudo`, `exec` runs as `node` and `corepack enable` fails there. The base template fixes it (next section).
10. Throwaway repo with Actions, Vercel and Netlify attached: create `refs/feega/autosave/x` through the API and move it ten times; count workflow runs, deploys and webhook deliveries.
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

## Trial of 2026-12-23

Real machines, USD 0.50 cap, `AGENT37_API_KEY` read from the environment only. Account limit 8 machines.

### The base template

`agent37-base` cannot run `bootstrapScript`: no `/vercel`, no `sudo`, `exec` runs as `node`, `corepack enable` is refused. Build `feega-base-<x-y-z>` once per published feega release:

```bash
npx vite-node scripts/cloud-image/build.ts <x.y.z> [--reuse] [--dry-run] [--max-usd <n>]
```

Environment: `AGENT37_API_KEY` (required, not for `--dry-run`), `AGENT37_REGION` (`eu` default, `us`, `ap-south`), `GITHUB_OUTPUT` (optional). The last stdout line on success is `{"template","tarball","sha256","version","minutes","estimatedUsd"}`; on failure it is `{"minutes","estimatedUsd"}`. Progress goes to stderr. Exit 0 ok, 1 failed, 2 usage, 130 interrupted.

What it does:

1. `npm pack feega@<x.y.z>` and compare the tarball with the registry integrity. Never builds from the checkout.
2. Refuses if the template exists: templates are never revised. With `--reuse`, an existing template marked checked for this tarball answers the same JSON with 0 minutes and makes no machine.
3. Creates `zz-hosttpl-build-<id>` from `agent37-base` (2 vCPU, 4 GB, 10 GB). As root: `mkdir -p /vercel && chown -R node:node /vercel && corepack enable`. Uploads `/vercel/feega-host-<x.y.z>.tgz`, checks its sha256 inside, installs the host and the Claude Code ACP adapter with the functions bootstrap uses. Not installed: the Playwright browser and its apt packages, `bun`, `opencode`.
4. Snapshots it (`filesystem`, private) with the description `feega unchecked <id>`, waits until ready, removes the machine.
5. Creates `zz-hosttpl-check-<id>` from the new template: tarball hash, installed package, host ready against a stub relay, editor up.
6. Sets the description to `feega checked sha256:<hash>`. A template without that mark must not be used.

A failure, Ctrl-C, SIGTERM, the 15 minute limit or the cap removes the machines of the run by name, then deletes the template the run made (`DELETE /v1/templates/{name}`). Anything left is printed as `LEFTOVER machine <name>` or `UNCHECKED template <name>`, with a non-zero exit. A hard kill skips the cleanup: look for `zz-hosttpl-*` by hand.

`--max-usd` (default 0.02) caps the estimated spend: before each machine the worst case (every machine of the run, awake to the time limit, whole minutes rounded up, at the Agent37 rate in `cost.ts`) must fit, and the run stops when the cap is reached. Only one machine is awake at a time.

Do not run two builds of one version at once. To deploy the image, set `AGENT37_TEMPLATE` to `template` and `SANDBOX_HOST_PACKAGE` to `tarball`.

Current template: production runs on `feega-base-0-9-1-k` since 2026-12-24 (host `feega@0.9.1`, `/vercel/feega-host-0.9.1-k.tgz`), built by hand, without the checked mark. Cold start: `POST /instances` with the template answers in 1.1 to 1.3 s, the first `exec` works 0.8 s later: about 2 seconds to a usable machine.

### Billing truth

- `GET /instances/{id}/events` is the billed minute, not the clock. An interval rounds up to whole minutes from its start (minimum one). The stop event of a machine stopped 21 s after it started was dated 60 s after the start and was there at the first poll. A stop and a start inside one billed minute leave no `instance.stopped` and no new `instance.started`. A sleep followed by a wake before the minute ends disappears from the list. This is why the morning check "events list started and stopped" failed: the trial restarted the machine inside the minute. It is not a missing event.
- `slept_at` is on the instance while it sleeps. A stopped instance has no stop time anywhere (instance, events, metrics: the series was empty for a machine awake two minutes).
- Rule now in `sessions()`: an open interval of a stopped, sleeping or failed instance is closed at the billed minute after `slept_at`, or after the moment we first see it stopped. Never left open, so a stop event that is missing or late cannot book zero. Recorded shapes: `agent37-billing.test.ts`.
- Customer charge (`machine-billing.ts`): a charge id now carries the second the session started; a reopen resets `charged_minutes` (a reopened machine was free for the minutes the last session had paid); a stopped row is charged up to its stop, the last partial minute rounded up as the provider bills it, for 24 hours after the stop; nothing is charged after the stop. Remaining gap: minutes between the last tick and a stop that is followed by a reopen before the next tick are lost (at most one reaper tick, five minutes). Our own clock decides the end for a stop we caused; `GET /usage` (two hours late, by day and instance, `awake_minutes`) stays the audit, not the charge.

### Proven and not proven

Proven on real machines: create from a template in 1.2 s; editor edit over the host socket lands in `+page.svelte` (`edited` message, file changed); Vite HMR over a WebSocket through the Agent37 preview URL with a signed link (`connected`, then `update` after a file change); `git` commit on an autosave ref and branch pushed to a bare remote inside the machine; stop, start: files, bare remote and node_modules there, processes gone (fresh boot), `feega host` back to "editor ready" in 3.0 s, start call to first working `exec` 1.8 s. Idle: with an outbound WebSocket open (a ping every 20 s) and no `exec`, the instance went to sleep 5 minutes after the last `exec` (idle timer ignores sockets, background processes and control-plane reads); sleep freezes processes and the socket kept working after the wake. Only `exec` counts as activity, so `extend` (`exec true`) stays the keep-alive.

Not proven: the Cloud relay (`relay.feega.link`, a Cloudflare worker with its own database): it cannot run inside the machine or be reached from a laptop without production. The host's outbound relay socket is therefore untested on Agent37; a plain outbound WebSocket to a public echo server is the stand-in. The GitHub App path (ticket route on Vercel, real GitHub, autosave to GitHub) is production only.

### Secrets inside the machine

Inside a machine, readable by the agent's user (`node`, no sudo, `/proc/<pid>/environ` of its own processes):
- `AGENT37_MANAGED_TOKEN`, injected by the platform into every process, with the LLM, search and tool proxy URLs that bill our wallet. The provider now creates with it blank; the blank survives stop and start. Never call those proxies.
- `FEEGA_SHARE_HOST_TOKEN` and the other `FEEGA_SHARE_*` values, in the environment of the host process for the share's life (up to 12 hours); the relay ends the share when the host stops.
- `/vercel/.feega-credential` (mode 600, owner `node`): an `fmc_` token, 20 minutes, one sandbox and one team, renewed every reaper tick, refused once the sandbox row is not live (`machine-credential.ts`, `machine-auth.ts`). It can spend that team's credits through the model route and nothing else.
- The archive ticket in the bootstrap script: one use, 10 minutes, one repo and one sha.
- The project's own `.env` values.
Not inside: the Agent37 account key (`sk_live_` found in no file or process), any GitHub token, anything of root's (`/proc/1/environ` refused). Agent37 itself sees every `exec` body, so these values pass through its control plane.

## Not documented by Agent37

Hypervisor and host sharing between customers; whether 169.254.0.0/16, 100.64.0.0/10 and 127.0.0.0/8 are in "private ranges"; header injection (absent); pagination and filters of `GET /instances`; limits on metadata size and value types; any uptime commitment; general API rate limits; per-session cost and network byte counters; the retry policy of webhooks; whether a VM sleep and wake keeps an open outbound WebSocket alive; the content of the Trust Center and SOC 2 report; ownership and funding of the company.
