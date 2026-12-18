# Host mode plan

Decision: `docs/adr/0004-host-mode.md`. Sandbox prices: `docs/research/sandbox-providers-2026-12.md`.

## Order

1. Registry and relay admission (1, 3), then the daemon (2): a host can pair and be seen.
2. Attach protocol and data channel (4, 5): a client can attach, leave and come back.
3. Surfaces (6, 7): browser and desktop.
4. Safety and coexistence (8, 9, 10) land before the first public release, not after.
5. Team sharing (14) with the registry and admission, before the first public release.
6. Cloud hosts (11) when 1 to 6, 9 and 15 are done.
7. End-to-end test (12) closes the first release.

## Tickets

All labelled `ready-for-human`.

| # | Ticket | Blocked by |
|---|---|---|
| 1 | #3785 Hosts registry and account page | none |
| 2 | #3786 `npx feega host`, headless daemon and pairing | 1 |
| 3 | #3787 Relay admission per host and revocation | 1 |
| 4 | #3788 Attach protocol, event log and reattach | 2, 3 |
| 5 | #3789 Editor protocol over the data channel | 3 |
| 6 | #3790 Web editor at `/app/hosts/<id>` | 4, 5 |
| 7 | #3791 Desktop host picker and `HostConnection` port | 4 |
| 8 | #3792 Coexistence with the user's repos and terminals | 2 |
| 9 | #3793 Resource limits and idle parking | 2 |
| 10 | #3794 Security hardening | 3, 4 |
| 11 | #3795 Feega Cloud team hosts (Vercel Sandbox first, Agent37 trial) | 2, 3, 9, 15 |
| 12 | #3796 End-to-end test and relay fallback numbers (fixes the cap) | 4, 5, 6 |
| 13 | #3797 Docs and changelog | 2 |
| 14 | #3801 Share a host with the team (one team host, realtime) | 1, 3 |
| 15 | #3802 Measure active CPU in `cost.ts` | none |

## Decided 2026-12-18

- Team sharing is in v1: org members, org roles, viewers cannot run agents, owner and admins revoke, clients attributed with presence.
- Relay fallback is free under a fair-use cap of 10 GB per month per host, p2p not counted. Free is throttled over the cap, Pro has a higher one. One constant. Final value after ticket 12 measures `share_p2p` and `share_fallback`.
- First Cloud provider is Vercel Sandbox. Fix `cost.ts` to measure active CPU first (15), then decide on Fly with data.

- Principle: solo local use is free. Users pay for collaboration; the cloud machine is an included bonus. Most users run Feega locally and share.
- Pricing per workspace, in €, with member caps. Free €0 (1 member, 1 agent, own machine); Pro €19 (up to 5, 3 agents, 2 vCPU / 4 GB, €5 compute); Studio €59 (up to 20, 6 agents, 4 / 8, €20); Business €129 (unlimited, 12 agents, 4 / 16, €50); Enterprise custom. Annual -20%. Pro 7-day trial.
- Free includes the full editor, agents with your own subscriptions, Flows, local use and read-only share links. Paid unlocks realtime editing with others, Studio for clients, the team workspace with synced projects and roles, and the cloud machine. Studio clients and viewers are not members.
- Compute upgrades +€25, +€50, +€100, shown as machine hours. Compute billing waits for cloud host mode; until then only software and AI credits sell.
- AI credits, optional second subscription: €20, €50, €100, €200 per month. Vercel AI Gateway at provider price, no token markup (https://vercel.com/docs/ai-gateway/pricing, /faq). Open decision: Stripe fee (about 1.5 to 3%): grant slightly less than face value, or absorb in software margin. Own Claude/ChatGPT subscriptions stay the default.
- Considered: pen.dev ($16/$48 per user, agents 1/3/6) and Rakazo/Lovable (no seats). Workspace pricing with member caps; unlimited members only on Business, since widening later is easy and taking away is hard.
- One machine per team, not per developer or project. Everyone connects to the same host session (presence, cursors, selections, edits, one dev server); each person's agents use separate worktrees. A solo user is a team of one. Limit: agents at once, Free 1, Pro 3, Studio 6, Business 12, Enterprise custom. Auto-sleep.
- Provider candidates: Agent37 (notes in the research page). Vercel stays until a real Agent37 trial passes; the owner creates the account.

## Open questions for the owner

- Pro fallback cap value.
- Agent37 trial account.
