# Sandbox providers for Feega Cloud, December 2026

Read 2026-12-18. Public pricing pages only: no sign-ups, no spend. A figure marked **unverified** came from a third party or was not on the official page.

Today Feega Cloud runs 2 vCPU, 4 GB sandboxes on Vercel Sandbox (`src/lib/server/cloud-sandbox/limits.ts`: `VCPUS = 2`, `MEMORY_GB = 4`; rates in `cost.ts`: $0.128 per vCPU-hour of active CPU, $0.0212 per GB-hour of memory, $0.08 per GB-month of snapshot).

## Reference session

2 vCPU, 4 GB, 8 h active a day, 22 days: **176 active hours**. Idle for the other 544 hours of a 720 h month: paused or stopped where the provider supports it, with 10 GB of state kept.

Providers that bill CPU only when busy (Vercel, Cloudflare) depend on utilisation. A dev server plus an agent waiting on an LLM is mostly idle CPU. The table shows 25% and, in brackets, 100% (what `cost.ts` books today as worst case).

Currency is as published (EUR for Hetzner). Prices exclude tax.

## Price table

| Provider | $/vCPU-h | $/GB-RAM-h | Per second | Session cost per month (176 h) | Idle rest of month |
|---|---|---|---|---|---|
| Vercel Sandbox (Pro) | 0.128 active CPU | 0.0212 provisioned | yes, 1 min minimum memory | **$26.2** at 25% CPU ($60.0 at 100%) | stop: $0 compute; snapshot $0.08/GB-mo (about $0.80) |
| E2B | 0.0504 | 0.0162 | yes | **$29.1** + Pro $150/mo | pause kept indefinitely; paused billing not stated |
| Daytona | 0.0504 | 0.0162 | yes | **$29.4** (disk beyond 5 GB: $0.000108/GB-h) | stopped: disk only; archived: free |
| Modal Sandbox | 0.071 ($0.00003942 per physical core-s = $0.1419/core-h; 1 core = 2 vCPU) | 0.0240 | yes | **$41.9** | no pause; terminate |
| Morph Cloud | about 0.05 per MCU (1 MCU = 1 vCPU + 4 GB), **unverified** | included in MCU | not stated | about **$17.6**, **unverified** | snapshots: $0.12/mo for 8 vCPU/8 GB/8 GB disk (official example) |
| Blaxel | tied to memory | 0.0414 ($0.0000115/GB-s) | yes | **$29.2** | standby $0; snapshots $0.20/GB-mo |
| Runloop | 0.1598 per 1 vCPU + 2 GB bundle | in bundle | yes | **$56.2** (MEDIUM, $0.3195/h) | suspend: no compute; plan gating **unverified** |
| Beam (Performance) | 0.05 | 0.01 | yes (ms for sandboxes) | **$24.6** (Shared tier: $7.7) | stopped VM: no compute |
| CodeSandbox SDK | credit based, $0.01486 per credit | | per credit-hour | about **$26** (10 credits/h = $0.1486/h for a 4 GB size, **unverified**) + paid plan | hibernates after 30 min idle |
| Northflank | 0.01667 | 0.00833 | yes | **$11.7** (+ $0.117/GB-mo disk) | paused service: no compute, volume billed |
| Fly Machines | shared-cpu-2x 4 GB: $25.39/mo; performance-2x 4 GB: $66/mo | RAM beyond preset $6/GB-mo | yes | **$6.2** shared, **$16.1** performance (+ rootfs) | stopped: rootfs $0.15/GB-mo |
| Cloudflare Containers | 0.072 ($0.00002/vCPU-s), active only | 0.009 ($0.0000025/GiB-s), provisioned | 10 ms | **$24.7** at 25% CPU (standard-3: 2 vCPU, 8 GiB, no 4 GiB size at 2 vCPU), $43.7 at 100%; includes $5 Workers Paid | sleeps: $0 |
| Agent37 (read 2026-12-22) | $0.0011 standard, $0.0027 VM (2.5x) | $0.00096 standard, $0.0024 VM | per minute | **$1.06 + disk** standard, **$2.65 + disk** VM (10 GB disk: $0.80/mo) | stopped or asleep: disk only |
| Hetzner Cloud (baseline) | n/a | n/a | hourly, capped monthly | **EUR 16.99 flat** CPX22 (2 vCPU, 4 GB, 80 GB) or EUR 4.79 if created per session and deleted | powered-off servers are still billed |

Notes on the computation:

- E2B: 352 vCPU-h x $0.000014 x 3600 = $17.74; 704 GB-h x $0.0000045 x 3600 = $11.40.
- Daytona and the Vercel memory line use the same 704 GB-h.
- Modal: 176 h x 3600 x 1 physical core x $0.00003942 = $24.98, memory 704 GB-h x 3600 x $0.00000667 = $16.90.
- Northflank: 0.06666 $/h x 176.
- Fly: month price / 720 h x 176 h. shared-cpu-2x 2 GB $13.39 plus 2 GB at $6 = $25.39.
- Cloudflare at 25% CPU: memory $12.67, CPU $6.34, disk $0.71, plan $5.

## Per provider

### Vercel Sandbox (status quo)

- Plans: Hobby is free within 5 h active CPU and 420 GB-h, 45 min sessions. Pro: sessions up to 24 h (the clock resets on stop and resume), up to 8 vCPU and 16 GB, 10,000 concurrent, 15 open ports, 64 GB NVMe. Egress: data out and all exposed-port traffic is billable; downloads are free. Pro usage is charged against the $20 monthly credit.
- Persistent sandboxes save a snapshot on stop; snapshots expire 30 days after last use by default.
- Dev servers: exposed ports give a URL. Node, git and vite work (Feega already runs this).
- SDK: first party, TypeScript, mature; Feega's `vercel-provider.ts` is written against it.
- The only provider in the table billing active CPU: idle dev servers are cheap, memory is the larger line.
- Source: https://vercel.com/docs/vercel-sandbox/pricing (read 2026-12-18).

### E2B

- $0.000014 per vCPU-s, $0.0000045 per GiB-s. Hobby: $0 plus $100 one-time credit, **1 h** sessions, 10 concurrent. Pro: $150/mo, 24 h sessions, 100 concurrent. Both: 8 vCPU / 8 GiB cap (32/32 on request). Disk free (10 / 20 GiB).
- Pause saves filesystem and memory; about 4 s per GiB to pause, about 1 s to resume. Paused sandboxes are kept indefinitely by default. Services are unreachable while paused.
- Egress price not on the page. SDK: JS and Python, the reference for the category.
- Not usable below the $150 Pro plan for an all-day dev environment.
- Sources: https://e2b.dev/pricing, https://docs.e2b.dev/sandbox/persistence (read 2026-12-18).

### Daytona

- $0.0504 per vCPU-h, $0.0162 per GiB-h, disk $0.000108 per GiB-h after 5 GiB free; per second. $200 free credits, startups up to $50k. Creation advertised under 90 ms.
- Stopped: disk only. Archived: free (containers only). Linux VM sandboxes support pause and resume and fork.
- Cap: 4 vCPU, 8 GiB, 10 GiB disk per sandbox by default organisation limits. Fine for 2 vCPU / 4 GB, tight for bigger Cloud tiers.
- Egress price not on the page. SDK: TypeScript and Python, preview URLs documented.
- Sources: https://www.daytona.io/pricing, https://www.daytona.io/docs/en/billing/, https://www.daytona.io/docs/en/sandboxes/ (read 2026-12-18).

### Modal

- Sandbox rates are about 3x container rates. Starter plan: $30/mo free credits, 1 TiB egress free; Team $250/mo with $100 credits. Egress after included: $0.04/GiB. Startup credits available (amount not stated).
- No pause price listed. Priciest sandbox in the table for this shape.
- Source: https://modal.com/pricing (read 2026-12-18).

### Morph Cloud

- Official docs define the MCU (1 vCPU-h + 4 GB RAM-h + 16 GB disk-h) and one snapshot example ($0.12/mo for an 8 vCPU / 8 GB / 8 GB disk snapshot). The per-MCU rate and plan prices are only in the logged-in console; about $0.05 per MCU and Team $40/mo come from a third-party aggregator: **unverified**.
- Strength: instant branch and snapshot of a running VM (Infinibranch).
- Sources: https://cloud.morph.so/docs/documentation/setup/plans (no prices), https://cloud.morph.so/web/subscribe (read via search result, 2026-12-18).

### Blaxel

- $0.0000115 per GB-s of memory, CPU scales with memory (no separate line). Scale to zero after about 5 s idle, resume about 25 ms with memory state. Snapshots $0.20/GB-mo, volumes $0.12/GB-mo. Free tier: 10 concurrent sandboxes and up to $200 credits. Max 256 GB RAM on Custom plan.
- Egress listed as included. YC Spring 2025 (P2025) per the YC directory.
- Source: https://blaxel.ai/pricing (read 2026-12-18); YC: https://ycombinator.com/companies/blaxel (via search, 2026-12-18).

### Runloop

- Predefined devbox sizes from the official docs: MEDIUM (2 vCPU, 4 GB, 8 GB disk) $0.3195/h; custom sizes up to 16 cores and 64 GiB. Compute is billed while initializing, running, suspending and resuming. Third parties list $0.108/CPU-h and $0.0252/GB-h and say suspend needs a $250/mo plan: **unverified**.
- Disk state survives suspend, memory does not. The official pricing page redirected to an unrelated URL on the day, so rates are from the docs only.
- Source: https://docs.runloop.ai/docs/devboxes/configuration/sizes.md (read 2026-12-18).

### Beam

- Performance $0.05/vCPU-h + $0.01/GiB-h; Shared $0.011 + $0.0055; Spot $0.0063 + $0.00135. Developer plan $20/mo includes $20 usage. Sandboxes billed per millisecond; stopped VMs have no compute charge. 30 concurrent vCPU on Developer.
- YC Winter 2022 (W22).
- Source: https://www.beam.cloud/pricing (read 2026-12-18); YC: https://www.ycombinator.com/companies/beam.

### CodeSandbox SDK

- Pricing page and credit table returned HTTP 403. From search results: $0.01486 per credit, Pico (2 cores, 1 GB) 5 credits/h = $0.0743/h, on-demand overage $0.1486/h, hibernation after 30 min without interaction. The 4 GB size and the plan fees are **unverified**.
- Source: https://codesandbox.io/docs/sdk/pricing (read through search snippets, 2026-12-18; page itself blocked).

### Northflank

- $0.01667/vCPU-h, $0.00833/GB-h, per second, storage $0.11657/GiB-mo, egress $0.06/GB, ingress free. Sandbox plan: free up to $20/mo of resources, 2 services, 2 jobs (credit card required). No seat fees. Bring-your-own-cloud option.
- It is a container platform, not a sandbox SDK: Feega would drive services, jobs and volumes through its API.
- Source: https://northflank.com/pricing (read 2026-12-18).

### Fly Machines

- Prices at Ashburn: shared-cpu-2x 2 GB $13.39/mo, performance-2x 4 GB $66/mo, extra RAM $6/GB-mo, stopped rootfs $0.15/GB-mo, volumes $0.15/GB-mo. Per second while running. Egress $0.02/GB NA/EU, $0.04 Asia Pacific/South America. Inbound free. Free plan: $5 of usage with a card.
- Machines API: create, start, stop, suspend. Public HTTP through Fly Proxy, so a preview URL per machine works. No sandbox SDK; Feega writes the lifecycle (it already has `provider.ts` as a port).
- Shared CPUs are throttled by a burst balance (not on the page); use performance for a dev server plus agent.
- Source: https://docs.fly.io/about/pricing (read 2026-12-18).

### Cloudflare Containers and Sandbox

- Workers Paid $5/mo includes 25 GiB-h memory, 375 vCPU-min, 200 GB-h disk. Overage: $0.0000025/GiB-s, $0.00002/vCPU-s (active only), $0.00000007/GB-s disk; 10 ms granularity. Sizes: standard-1 (1/2 vCPU, 4 GiB), standard-3 (2 vCPU, 8 GiB), max standard-4 (4 vCPU, 12 GiB). Egress $0.025/GB NA/EU after 1 TB.
- Containers sleep on timeout; snapshots free during beta, price at GA unknown. HTTP reaches a container only through a Worker; Sandbox SDK has a preview guide. Max RAM is small (12 GiB), so no large Cloud tiers.
- Sources: https://developers.cloudflare.com/containers/pricing/, https://developers.cloudflare.com/sandbox/ (read 2026-12-18).

### Koyeb

- Pricing page lists GPU instances and Postgres only; no CPU-only instance or sandbox price appears. Pro $29/mo (+$10 compute), 1 TB egress, startups up to $30k credits. Cannot be costed from the page.
- Source: https://www.koyeb.com/pricing (read 2026-12-18).

### Agent37

Read 2026-12-22 from agent37.com: the home page, `/pricing`, `/terms`, `/dpa`, `/abuse`, `/benchmarks`, the docs (`/docs/llms-full.txt`, 100+ pages), `status.agent37.com`. `trust.agent37.com` answered 403 to a script, so the SOC 2 claims are unread. No account, no API call. "Not documented" means the docs say nothing.

**Company.** Terms: "an agreement between you and Agent 37 Inc.", governed by "the laws of the State of New York", courts in New York. Home page: "Backed by Y Combinator" (not checked against YC's directory); founders are not named on the site, the docs give `vishnu@agent37.com` for account requests. Not documented: headcount, funding, revenue.

**Prices** (pricing page and `/docs/agents-api/billing`). Prepaid wallet, "No subscription, no plan fee, no minimum", "$0 per start, resume or fork", "$0 egress", per minute.

| Item | Published |
|---|---|
| vCPU | $0.80 per vCPU-month (home page: $0.0011 per vCPU-hour) |
| RAM | $0.70 per GB-month |
| Disk | $0.08 per GB-month, billed for as long as the instance exists |
| Standard sandbox, 2 vCPU / 4 GB / 4 GB disk | $4.72/month, $0.32 while sleeping |
| Full VM, same shape | $11.32/month: "it costs 2.5x the compute rate ... Disk pricing stays the same" |
| Performance (cores held for it) | 4x compute |
| Meter | "`running`, and the transitional states ... The full compute rate"; "`sleeping`, `stopped`, or `waking` ... The disk rate alone" |

Hour at 2 vCPU / 4 GB with 4 GB disk: standard $0.00647, VM $0.0155. With the 10 GB disk we use: standard $0.00712, VM $0.01616. The home page's "$0.37 per hour of uptime" contradicts every other figure (it is not what the rate table gives); treat it as an error.

Limits tied to money: "32 GB of memory running at once" before the first top-up, 40 GB after any top-up, 200 GB at $50 of lifetime top-ups, 1,000 GB at $250, 3,200 GB on the $500/month plan. A create past it returns `409 instance_limit_reached`. A create needs one day of the running rate in the wallet or `402 insufficient_balance`. Top-ups $5 to $10,000 through Stripe. "Automatic top-up is on by default"; it can be switched off, which makes the wallet a hard spending cap. Negative balance: instances are force-slept, and "An instance left suspended for 30 days is permanently deleted."

**Isolation.** Home page: "Every standard sandbox runs under gVisor, with its own filesystem and a hard disk quota. A full VM runs its own Linux kernel." Pricing FAQ: "A standard sandbox shares host resources"; a VM is "a whole Linux machine with its own kernel on shared host cores". Concepts: "Runs on dedicated servers in the United States." DPA sub-processors: OVH ("Instance servers"), AWS ("Additional instance servers at peak demand"), Cloudflare (routing, backups), Stripe, Grafana Labs. The VM hypervisor is not named ("KVM hardware virtualization", `/dev/kvm` present inside). Not documented: Firecracker or Cloud Hypervisor, host-kernel patch cadence, side-channel mitigations, whether VMs of different customers share a host.

**API.** Two planes, one `sk_live_` key (shown once at creation; optional IP allowlist of up to 20 ranges and an expiry date per key).

| Plane | Base | Auth |
|---|---|---|
| Sandbox API | `https://api.agent37.com/v1` | `Authorization: Bearer sk_live_...` |
| Machine plane (exec, logs) | `https://sandbox.agent37.app/v1` | `X-Agent37-Key: sk_live_...` |
| Instance and preview URLs | `https://{id}.agent37.app`, `https://{id}-{port}.agent37.app` | `X-Agent37-Key` or a signed URL |

Endpoints used by the adapter: `POST /instances` (fields `template`, `type` default|vm|performance, `resources`, `region`, `name`, `metadata`, `env`, `network`, `auto_sleep`, `idle_timeout_seconds`, `auto_wake`, `auto_delete_seconds`, `public_ports`, header `Idempotency-Key`), `GET /instances` ("newest first", `{data: [...]}`), `GET|PATCH|DELETE /instances/{id}`, `POST /instances/{id}/stop|start|sleep|restart|resize|fork|snapshot`, `GET /instances/{id}/events`, `/metrics`, `/logs`, `POST /instances/{id}/signed-url`, `POST .../exec`, `GET /billing`, `GET /usage`, `POST /webhooks`. Instance ids are server-made: "A bare 10-character lowercase alphanumeric id, no prefix." A name is only a label.

- **Files.** "These endpoints are served by the agent on an agent template ... A template with no agent, `agent37-base` included, does not have them: move files there with `scp` over SSH." Over the API, only `exec`. Exec body "capped at 1 MB".
- **Commands.** `POST .../exec` body `command` (run with `sh -c`), `user` (default or `root`), `background`, `name` (idempotent resend). No `env`, `cwd`, or stdin field. Reply `exit_code`, `stdout`, `stderr` (each capped at 512 KB), `truncated`. Waits up to 15 minutes, then `504 try_again` and the command keeps running. `background: true` returns `{pid}` and the command "keeps running with no time limit". "A background command does not count as activity."
- **Ports and preview URLs.** Every port has a URL, no declaration. "Instance URLs require auth on every request": key header, or a signed URL (`ttl_seconds` 60 to 604800, "cannot be revoked before it expires"), or an `embed` URL with the token in the hostname. A public port gives "a permanent, unauthenticated HTTPS URL" (random 20-char slug unless a prefix is set).
- **WebSockets.** "WebSocket upgrades pass through too". SSE passes. "The limit is on silence, not on total time: 15 minutes". UDP is not carried ("the Agent37 edge does not carry" UDP).
- **Sleep and wake.** `auto_sleep` with `idle_timeout_seconds` 300 to 259200: "Activity is data flow in either direction on any of the instance's URLs, or a command run through exec ... A running process, or a call the instance makes out to another service, never resets the timer". Sleep keeps memory and processes ("a dev server you left running is still running when the instance wakes"), with rare fresh boots (`status_reason: memory_not_restored`) and `memory_not_saved` when memory is near full. `stop` while a checkpoint is being written returns `409 try_again` "for tens of seconds". `POST /sleep` and `/start` exist; neither is billed.
- **Stop.** Keeps disk, loses memory, "Only an explicit `stop` produces this state; the platform never stops an instance on its own." There is no max lifetime or deadline.
- **Disk.** 2 to 60 GB on a VM of 2 vCPU / 4 GB. "The whole disk persists". Backups: nightly into seven slots of "`/home/node`", on demand with a 15-minute rate limit, restore in place; "Backups and restores are free"; "A copy of the instance's data stays in backup storage for seven days after the delete".
- **Snapshots.** "Save an instance as a template, then start any number of new instances that already hold its files." Mode `filesystem` or `full` ("`full` is for `vm` and `performance`"). Billed "$0.08 per GB per month ... until its template is deleted". Snapshots are templates in the workspace, deleted with `DELETE /templates/{name}`.
- **EU region: yes.** An earlier note here said Agent37 was US only; that is wrong. `region: "eu"` exists and the docs and the DPA say it is "France or the UK" (DPA: "Europe (France or the United Kingdom)"). Which of the two a given instance lands in is not selectable and the city and hosting provider are not named. Only VM and Performance instances run there, so a standard (gVisor) instance cannot be created in `eu`: every EU sandbox is the 2.5x VM type. The instance's storage stays in the EU and EU backups are stored in the EU, but the control-plane record of every instance (id, name, metadata) is in the US, and the default region is US. "There is no fallback": a full EU answers `503 no_capacity`. Our default is `eu`; it is correct, and the DPA wording must say "France or the United Kingdom", never "the EU". Unconfirmed: which of the two, and whether the UK counts for the customer's contract; both are questions in the trial email.
- **Regions.** `us`, `eu` ("France or the UK"), `ap-south` (Mumbai). "`eu` and `ap-south` run VM and Performance instances only", a `default` create there is `400`. Region fixed for the life of the instance; "There is no fallback" (`503 no_capacity`). EU backups stored in the EU; the control-plane record of every instance and ap-south backups are in the US.
- **Outbound network.** `network`: `"allow-all"` (default), `"deny-all"` ("Nothing, including DNS"), or `{allow: [...]}`: up to 100 domains and IPv4 addresses and ranges. A change "applies to the running instance within seconds, with no restart". "Private ranges stay blocked ... an instance can never reach private networks, other instances, or the machine it runs on." Domain entries cover HTTPS 443 only. IPv6 entries are `400`. Not documented: that 169.254.0.0/16 (cloud metadata), 100.64.0.0/10 and 127.0.0.0/8 are in "private ranges". **There is no way to add a header to a request, no path or method match, no credential brokering.**
- **Tags.** None. Only `name` (a label, not unique) and `metadata` ("Your own key/value pairs. Stored, never interpreted"). No filter on `GET /instances`; no pagination parameter is documented.
- **Usage and cost.** `GET /usage` by UTC day, by instance, with `compute.cpu_micros`, `memory_micros`, `disk_micros`, `awake_minutes`; "Compute lands here within two hours". `GET /instances/{id}/events` ("instance.started, instance.woke, instance.slept, or instance.stopped", on the billed minute, from 2026-11-08). `GET /instances/{id}/metrics`: CPU cores, memory (empty on a VM) and disk, sampled about once a minute, 14 days. Not documented: per-session cost, active-CPU billing (billing is by awake time), network byte counters.
- **Webhooks.** `POST /v1/webhooks` (5 per workspace): a signed POST "every time one of your workspace's instances changes status". Not documented: retry policy beyond `last_failure`.
- **Rate limits.** Only on-demand backups (429) and ten concurrent template builds. Not documented: general API rate limits.

**Data and GDPR** (`/dpa`). Agent37 is the processor; "the United States (the default), Europe (France or the United Kingdom) or India", "An instance's storage stays in that region." SCCs module 2 and 3 incorporated, UK addendum, Swiss addendum. Breach notice "within 48 hours". 30 days' notice of a new sub-processor. "Agent 37 does not use Customer Personal Data ... to train". EU Article 27 representative named. Audit once a year. Delete: "its storage is erased at once and its backups are permanently deleted after 7 days"; automatic backups can be turned off on request by email.

**Terms.** Prices can change "we will give notice". "We do not promise a specific uptime level unless we have agreed to one with you in writing." Liability capped at twelve months of fees or $100. Acceptable use bans mining, malware, "circumvent metering, resource limits, or instance isolation", and "resell bare access to the Service as if it were your own hosting platform, without a written agreement with us. Building the Service into your own product ... is expected and welcome." Selling machine hours for credits needs a written agreement or an answer from them.

**Status** (read 2026-12-22 15:15 UTC). All services green, but incidents in the last 11 days: "Some sandboxes were unreachable after waking" 47 min (Dec 12), "Network issues for some US sandboxes" 1 h 41 min (Dec 16), "Some sandboxes are unreachable" 3 h 24 min (Dec 20, US) and 19 min (Dec 21), with Europe and India flagged on Dec 20 and 21. Earlier: sandbox creation degraded 1 h 5 min (Oct 29), US interruption 21 min (Oct 20).

**Benchmarks** are their own (ComputeSDK, hpc-sandbox-benchmarks repos published by `agent37-platform`): "Cost of 1,000 builds ... Agent37 $0.99, Vercel Sandbox $27.64". Not independently checked.

Source for all: https://www.agent37.com/docs, https://www.agent37.com/pricing, /terms, /dpa, https://status.agent37.com (read 2026-12-22). Raw text kept outside the repo.

### Hetzner Cloud (baseline)

- Regular Performance, EU: CPX22 2 vCPU / 4 GB / 80 GB EUR 16.99/mo (EUR 0.0272/h), 20 TB traffic. CPX42 8 vCPU / 16 GB EUR 59.49. Dedicated vCPU CCX13 2 vCPU / 8 GB EUR 36.99. US plans cost more with 1-5 TB traffic (CPX21 3 vCPU / 4 GB EUR 32.49).
- Cost-optimized CX23 (2 vCPU / 4 GB EUR 5.99) was "currently unavailable" on the day.
- Billed even when powered off; deleting stops billing and loses the disk unless snapshotted.
- No sandbox API: we run the Feega host on it ourselves (see ADR 0004), packing several sessions per server.
- Sources: https://www.hetzner.com/cloud/regular-performance/, https://www.hetzner.com/cloud/general-purpose/, https://www.hetzner.com/cloud/cost-optimized/ (read 2026-12-18).

## Fit for Feega

Feega needs: Node, vite, git, a coding agent, a long-lived dev server, a preview URL, and a pause between sessions that keeps files.

| Provider | Long-lived dev server + agent | Preview URL | Persistence between sessions | Max box | SDK |
|---|---|---|---|---|---|
| Vercel | yes (24 h sessions on Pro) | exposed ports | snapshot / persistent sandbox | 8 vCPU / 16 GB (Pro) | first party, in use |
| E2B | yes (Pro) | yes | pause with memory | 8 / 8 GiB | best known |
| Daytona | yes | yes | stop / archive | 4 / 8 GiB default org cap | good |
| Blaxel | yes | yes | standby with memory | 256 GB | good, younger |
| Beam | yes | yes | stop | per plan | fine |
| Fly | yes | yes (proxy) | stop / suspend, volumes | large | REST only |
| Cloudflare | yes, via Worker | via Worker | beta snapshots | 12 GiB | fine, Workers-bound |
| Hetzner | yes | we build it | disk | large | none |

## Recommendation

1. **Cheapest robust: Fly Machines**, `performance-2x` 4 GB: about **$16 per session-month** against $26 on Vercel at 25% CPU and $60 at 100%. Per-second billing, stop at $0.15/GB-mo, suspend, public proxy, big boxes, mature platform. Cost: no sandbox SDK, so Feega owns create/stop/resume (the `provider.ts` port already isolates this) and the abuse and cost caps in `cloud-sandbox/` keep applying. Avoid `shared-cpu` for agents.
2. **Runner-up: stay on Vercel Sandbox.** At 25% active CPU it is about $26, only about $10 above Fly, with zero migration, first-party SDK and a 24 h session. Its cost is the worst of the field if utilisation stays near 100%, which `cost.ts` assumes when it has no measurement. Measure real active CPU per session before deciding to move.
3. Best SDK alternative if Vercel stops fitting: **Daytona** ($29.4, disk-only stopped billing, $200 free credits) over E2B (needs $150/mo Pro).

For host mode (ADR 0004) the cheapest way to sell machine power is a Feega host on our own Hetzner or Fly VMs: CPX42 at EUR 59.49 holds 4 reference sessions at EUR 14.9 each with no overcommit. That beats every sandbox SDK but moves capacity planning to us.

Do not move on this alone: the saving is under $10 per active user-month, and a migration costs more than a year of that for the first few hundred users.

## Gaps

- Morph, Runloop plan gating, CodeSandbox sizes: unverified (see above).
- Koyeb: no sandbox price published on the page.
- Fly per-second preset prices did not render; monthly prices are used.
- Egress for E2B, Daytona, Runloop not on their pricing pages.
- YC batches confirmed only for Beam (W22) and Blaxel (P2025). Not confirmed for E2B, Daytona, Koyeb, Modal, Morph, Runloop.
