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

Numbers supplied by the owner, not yet checked against the provider's pages.

- $0.80 per vCPU-month, $0.70 per GB-month, billed per minute.
- Sleep bills the disk only.
- One preview URL per port.
- US only. No SDK. Shared cores.
- Auto-sleep ignores running processes: Feega must stop the host itself.
- Candidate for team hosts. Vercel stays until a real Agent37 trial passes; the owner creates the account.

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
