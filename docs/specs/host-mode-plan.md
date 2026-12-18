# Host mode plan

Decision: `docs/adr/0004-host-mode.md`. Sandbox prices: `docs/research/sandbox-providers-2026-12.md`.

## Order

1. Registry and relay admission (1, 3), then the daemon (2): a host can pair and be seen.
2. Attach protocol and data channel (4, 5): a client can attach, leave and come back.
3. Surfaces (6, 7): browser and desktop.
4. Safety and coexistence (8, 9, 10) land before the first public release, not after.
5. Cloud hosts (11) when 1 to 6 and 9 are done.
6. End-to-end test (12) closes the first release.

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
| 11 | #3795 Feega Cloud hosts | 2, 3, 9 |
| 12 | #3796 End-to-end test and relay fallback numbers | 4, 5, 6 |
| 13 | #3797 Docs and changelog | 2 |

## Open questions for the owner

- Quota for relay fallback traffic per self-run host, and whether it is free.
- First Cloud provider: Fly Machines (cheapest) or Vercel Sandbox (no migration).
- Whether a host may be shared with a team in v1 (the ADR says owner only).
