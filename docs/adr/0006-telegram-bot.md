# 0006 Telegram bot: per-request attach, cron for pushes

## Status

Proposed, 2026-12-20. Server side in a PR to `dev`. Nothing deployed, migration not applied, no bot token used.

## Context

Users want to chat with their agents and apply proposals from Telegram. The agents live on a host (`npx feega host`, the desktop app or Feega Cloud) reached through the relay with the editor protocol (`ai-list`, `ai-send`, `proposals-list`, `proposal-accept`, `proposal-discard`). The web app runs on Vercel functions: no inbound socket, no process that outlives a request.

## Decision

1. **Per-request attach.** Each Telegram update opens one WebSocket to the host through the relay, as the linked user, does its work and closes it. The server runs the same admission as `POST /api/v1/hosts/[id]/attach` (`admit()` with the user's org role and host membership), signs the same short-lived ticket (`host-attach.ts`, now shared by both), trades it for the relay cookie and connects to `/feega-host`.
2. **Streaming inside the request.** A text message is sent with `ai-send`, then the webhook stays open up to 45 seconds editing one Telegram message at most every 1.5 seconds (a message splits at 3900 characters). If the agent is still working, the bot says so and the chat is remembered as running.
3. **Pushes from a cron, not from the host.** `/api/v1/telegram/notify` runs every minute, attaches to each linked user's host, lists chats and proposals, and sends what is new: a ready proposal as a message with apply and skip buttons, a chat that stopped running as "finished". The first run after linking only records what exists, so no backlog is pushed. Latency is up to one minute.
4. **Identity.** `/start <token>` links a Telegram user to a Feega user and org. The token is random, stored as a sha256 hash, valid ten minutes, deleted on first use. Telegram user ids are never trusted without a `telegram_links` row. The webhook is authenticated by the `X-Telegram-Bot-Api-Secret-Token` header.
5. **One client module.** `packages/host-client` speaks the editor protocol over any socket and imports nothing from the app. The app wires the socket, the relay ticket and Telegram around it.

## Alternatives rejected

- **Host pushes events to the server.** Instant, but it needs a new outbound channel and a signed endpoint in the host daemon, and it ships only when the user updates `npx feega`. Revisit if one minute is too slow.
- **A long-lived worker holding sockets.** A second always-on service to run and pay for, for a v1.

## Consequences

- A push is at most a minute late and an agent that starts and ends between two ticks is not announced unless Telegram started it.
- Each linked user costs one relay connection per minute while their host is online. Offline hosts are skipped before connecting (last seen within three minutes).
- A new chat started from Telegram adopts the first chat id the host reports; two agents running at once on one host could cross.
- `database.types.ts` is not regenerated until the migration is applied; the bot reads through an untyped client.
