# Cloud on

Switch-on plan for Feega Cloud: saved work, machine and AI credits, the phone's subscriptions. Read from `origin/dev` at `16db53779`. Nothing here was run: no env change, no Stripe or RevenueCat write, no database write, no sandbox, no model call. Values of secrets are never written in this file, only names.

Related: `docs/runbooks/ai-credits-rollout.md` (older, shorter; its migration list stops before the two trial files below), `docs/specs/agent37-migration.md` (checklist; Agent37 is not part of day one), `docs/runbooks/sandbox-snapshots.md`.

State at the start: the credit and saved-work migrations are applied in production (2026-12-22). 0.9.0 is live. `FEEGA_AI_ENABLED` and `SANDBOX_SAVE_OUT` are not set. Provider is Vercel Sandbox (`SANDBOX_PROVIDER` unset).

## Blockers: fixed in code

| # | Was | Now |
|---|---|---|
| B1 | A SANDBOX store event granted real credits. | Only teams in `CREDITS_SANDBOX_ORG_IDS` get credits from a SANDBOX event, at most one Small plan (1,300 credits) a month, under the id `sandbox:<transaction>`. Others are acknowledged, logged `store_sandbox_ignored`, nothing granted. TestFlight purchases are SANDBOX events too. |
| B2 | A paid credit plan did not open machines. | A paid credit plan gives the paid allowance with no Pro seat; roles are unchanged. Pro keeps its own. |
| B3 | Fresh accounts refused. | A paid plan or Pro passes the 24 h age check. Free use keeps it. The confirmed email check stays for everyone. |
| B4 | No alert. | One mail per kind per day to `OWNER_ALERT_EMAIL` (nothing if unset): a team cap, the global cap at 50, 80 and 100 percent, an hour above a quarter of the daily cap. |
| B5 | No total ceiling. | `SPEND_DAILY_CAP_USD` and `SPEND_MONTHLY_CAP_USD` cap machines and AI together, in dollars. Unset or zero means nothing starts. Checked before a machine opens and before an AI request reserves credits; the reaper saves and stops running machines at the cap. Opens answer "Cloud is full for today." The reading is cached 60 seconds, so the overshoot is at most a minute of spend. AI spend counts one credit as one cent. The caps count only what we give away (free trial credits, sandbox grants, teams without purchased credits). Spend of a team with a live purchased grant (Stripe or store, not listed in `CREDITS_SANDBOX_ORG_IDS`) is not counted: its limit is its prepaid balance. That spend is only watched: one mail a day when it passes `SPEND_PAID_DAILY_ALERT_USD` (default 50), nothing is stopped. If the paying teams cannot be read, everything counts against the caps. |

New names, all Production on Vercel: `SPEND_PAID_DAILY_ALERT_USD` (optional), `CREDITS_SANDBOX_ORG_IDS` (comma list of team ids; the App Review demo team and the founder's test team), `SPEND_DAILY_CAP_USD`, `SPEND_MONTHLY_CAP_USD`, `OWNER_ALERT_EMAIL`. The mail goes through `RESEND_API_KEY`.

Still open: the account of an App Review reviewer must be 24 h old unless the team is paid or on a store trial grant; use the aged demo account. Sections 3 and 5 below describe the state before these fixes where they say "today"; the table above wins.

Not blockers but known: Cloud agents run on Feega credits only (section 6); the kill switch and `stop-all` do not save work first (section 4); signing in to Claude Code or Codex on a machine is not possible.

## The order

| Step | What | Who |
|---|---|---|
| 0 | Check the database and the names set on Vercel | agent |
| 1 | Release the fixes above to production when the founder says | founder |
| 2 | Machines for one team, capped, saving on | founder sets, agent checks |
| 3 | Saved-work real case | agent runs, founder watches |
| 4 | Stripe live objects | founder |
| 5 | RevenueCat and App Store | founder, agent reads |
| 6 | Vercel AI Gateway credits and a project budget, then `FEEGA_AI_ENABLED` | founder |
| 7 | First-day test | founder buys, agent watches |
| 8 | App Review | founder |

Saved work comes before credits on purpose: while credits are off the machine is free for the team in the allow list and capped; the moment credits are on, a machine can be stopped for lack of credits, and it must save first.

### Step 0. Check

Agent, read only.

1. `node scripts/schema-drift-check.mjs`. Expected: no drift. The migrations that must be there, in order: `20261220120000_feega_ai_credits`, `20261222140000_cloud_saved_work`, `20261222145000_feega_ai_credit_holds`, `20261222150000_cloud_saved_work_alert`, `20261222160000_cloud_saved_work_copy_state`, `20261222170000_cloud_saved_work_warned`, `20261223120000_feega_monthly_credits`, `20261223130000_feega_addon_subscriptions`, `20261223140000_feega_machine_charges`, `20261224100000_credits_by_period`, `20261224110000_store_credits_by_period`, `20261225100000_store_trial_credits`, `20261225110000_trial_credits_machine_only`. The last two are not in the older rollout runbook.
2. Not in `supabase/migrations`, and not needed on Vercel: the `agent37` provider check and `cloud_tarball_tickets`. They matter only if `SANDBOX_PROVIDER=agent37`. Do not set it.
3. Founder or agent with the Vercel CLI: `vercel env ls production` prints names only. Compare with section 1.
4. Back: nothing changed.

## 1. Variables

Every name below exists in the code. All are Production on Vercel unless marked.

### Machines

| Name | Needed | Effect | Today |
|---|---|---|---|
| `VERCEL_SANDBOX_TOKEN`, `VERCEL_SANDBOX_TEAM_ID`, `VERCEL_SANDBOX_PROJECT_ID` | yes | Vercel Sandbox credentials. All three or the provider counts as unconfigured. | check |
| `RELAY_SIGNING_SECRET` | yes | Without it `sandboxDeps()` returns null and the reaper answers `skipped: not_configured`. | check |
| `RELAY_SIGNING_KID`, `RELAY_HTTP_URL`, `RELAY_TICKETS` | as the relay needs | Read by the share and relay code. | check |
| `SANDBOX_ORG_IDS` | yes | Comma list of team ids. Empty means nobody (`not_allowed`). `*` means everybody. Day one: one id. | check |
| `SANDBOX_DAILY_CAP_USD`, `SANDBOX_MONTHLY_CAP_USD` | set explicitly | Per team, in dollars. Defaults 2 and 20. Day one: 1 and 3. | probably unset |
| `SANDBOX_KILL` | no | `1` refuses every open. Does not stop running machines. | unset |
| `SANDBOX_SAVE_OUT` | yes, step 2 | `1` turns on saving before a stop, autosave, private copy, alert mail, clean-up. | unset |
| `SANDBOX_BASE_SNAPSHOT_ID` | yes | The base image. | check |
| `SANDBOX_HOST_PACKAGE`, `SANDBOX_HOST_TARBALL`, `SANDBOX_REGION` | no | Defaults the version in `inspect/CHANGELOG.md` (a pin older than it is ignored), none, `fra1`. | |
| `SANDBOX_ARCHIVE_ORIGIN` | no | Default `https://oh.feega.app`. Also the origin of links in the alert mails. | unset is right |
| `SANDBOX_PROVIDER` | no | Keep unset (Vercel). | unset |
| `AGENT37_API_KEY`, `AGENT37_REGION`, `AGENT37_TEMPLATE` | no | Agent37 only. Not day one. The SQL is `docs/runbooks/agent37-switch-on.sql`; the order is in `docs/specs/agent37-migration.md`. | unset |
| `CLOUD_DEFAULT_RUNTIME` | no | `browser` makes the browser VM the default runtime. | |
| `CLOUD_ORG_IDS` | no | Teams that bypass plan limits (24 h a day, 5 machines each). Keep the test team out of it. | check |
| `FREE_CLOUD_UNTIL` | decide | Default `2027-02-11` when unset: the free window stays open for seats and paid features. Empty value ends it. The founder decided Cloud is paid again; confirm the value on Vercel matches. | check |
| `CRON_SECRET` | yes | Bearer for the crons and `stop-all`. | check |
| `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_SLUG` | yes | Saved work writes to GitHub with the App. | check |
| `RESEND_API_KEY` | yes | Alert mails of saved work; without it no mail can be sent. | check |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Already set. | set |

Crons in `vercel.json`: the reaper `/api/v1/cloud/sandbox/reap` every 5 minutes does reap, charge (only when credits are on), autosave and clean-up. `/api/v1/cloud/sandbox/autosave` is not in `vercel.json` and does not need to be: the reaper autosaves on every tick. Adding the minute cron lowers the loss window from 7 to 3 minutes after a pause.

### Credits and AI

| Name | Needed | Effect |
|---|---|---|
| `FEEGA_AI_ENABLED` | yes | `1`, `true` or `on`. Turns on credit plans, machine charging, the grace stop, the notices, Pro credits per editor, the AI route and `/api/v1/billing/credit-plan`. |
| `FEEGA_AI_UPSTREAM_KEY` | no | Optional. Set, the proxy talks to Anthropic directly with this key. Unset (default), it uses the Vercel AI Gateway, authenticated with the project's OIDC token read from each request, or `AI_GATEWAY_API_KEY` if set. `aiOffered` needs `FEEGA_AI_ENABLED` and either way of authenticating. |
| `FEEGA_AI_UPSTREAM_URL` | no | Default `https://ai-gateway.vercel.sh` (gateway) or `https://api.anthropic.com` (key). Only for a fake upstream in tests. |
| `STRIPE_SECRET_KEY` | yes | Live key. Credit plan prices are found by lookup key, so no price id variable is needed for credits. |
| `STRIPE_PRICE_CLOUD_MONTHLY`, `STRIPE_PRICE_CLOUD_ANNUAL`, `STRIPE_PRICE_CLOUD_MONTHLY_USD`, `STRIPE_PRICE_CLOUD_ANNUAL_USD` | yes for Pro seats | Price ids printed by `scripts/stripe-setup-prices.mjs`. USD is sold only when both USD ids are set. |
| `STRIPE_PORTAL_CONFIGURATION`, `STRIPE_RETENTION_COUPON` | optional | Billing portal and cancel offer. |
| `STRIPE_API_URL` | never in production | Test double. |
| `REVENUECAT_WEBHOOK_SECRET` | yes | Without it every webhook is answered 401. |
| `ADMIN_EMAILS` | yes | Opens `/app/admin/stats/sandboxes`. |

### Phone (EAS build environment, not Vercel)

| Name | Effect |
|---|---|
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | Public SDK keys. Missing key means mode `unavailable` and the paywall is hidden. |
| `EXPO_PUBLIC_REVENUECAT_TEST_KEY` | Expo Go preview only. Not in the production build. |

Check: `vercel env ls production` for names. Behaviour: with the switch off `GET /api/v1/billing/credit-plan?org=<id>` answers 404 `not_open` and the phone shows "not open".

Back: unset the name and redeploy. A change to a Vercel variable applies only to a new deployment; production deploys run from the `Deploy` workflow on `main`, so "redeploy" means re-running it.

## 2. Stripe

Run first with a test key, then with a live key and `--live`: `STRIPE_SECRET_KEY=<key> node scripts/stripe-setup-prices.mjs`. The script is idempotent: it finds a price by lookup key and creates only what is missing. The founder runs it; the key stays in the founder's shell.

### Credits (what the credit plans need)

Product `feega_ai_credits`, name "Feega AI credits", tax code `txcd_10105002`, metadata `app=feega`.

| Lookup key | Currency | Amount | Interval | Credits per month |
|---|---|---|---|---|
| `feega_credits_20_eur` | eur | 20.00 | month | 2,000 |
| `feega_credits_50_eur` | eur | 50.00 | month | 5,000 |
| `feega_credits_100_eur` | eur | 100.00 | month | 10,000 |
| `feega_credits_20_usd` | usd | 20.00 | month | 1,800 |
| `feega_credits_50_usd` | usd | 50.00 | month | 4,500 |
| `feega_credits_100_usd` | usd | 100.00 | month | 9,000 |

Each is a flat price (`unit_amount` 2000, 5000, 10000), `tax_behavior` exclusive, metadata `app=feega`, `kind=ai_credits`, `monthly_credits=<credits>`. Checkout looks the price up by `lookup_key` with `active: true`; a missing one answers `no_price`. Prices are shown excluding VAT.

### Pro seats (already live for existing subscribers; the same script keeps them)

Product `feega_pro`, name "Feega Pro", tax code `txcd_10103001`. Graduated tiers, `tax_behavior` exclusive:

| Lookup key | Environment variable | Per seat per month by band |
|---|---|---|
| `feega_pro_bands_monthly_eur_v2` | `STRIPE_PRICE_CLOUD_MONTHLY` | 15 up to 3, 13 up to 10, 11 up to 25, 9 above |
| `feega_pro_bands_annual_eur_v2` | `STRIPE_PRICE_CLOUD_ANNUAL` | the monthly amounts times 12 times 0.8, charged yearly |
| `feega_pro_bands_monthly_usd_v2` | `STRIPE_PRICE_CLOUD_MONTHLY_USD` | same bands |
| `feega_pro_bands_annual_usd_v2` | `STRIPE_PRICE_CLOUD_ANNUAL_USD` | same bands, yearly |

Pro also grants 300 credits per editor each month once credits are on (`PRO_CREDITS_PER_EDITOR`). Machine hours and AI from those credits are a cost the Pro price has to cover.

### Not needed

`feega_monthly_9` and the retired `feega_monthly_8/16/32/64/128/256`: legacy plans for existing subscribers, read only. One-time top-ups of 10, 20 and 50 use inline price data at checkout: no object to create.

Stripe has no app webhook. Credits land on return from checkout and otherwise at the hourly `/api/v1/billing/seats/reconcile`, which also grants renewals, revokes refunds and closes stale holds.

Check (founder, Stripe dashboard or CLI, live mode): `stripe prices list --lookup-keys feega_credits_20_eur --live` returns one active price per key above; all six exist; `tax_behavior` is `exclusive`.

Back: archive a wrong price (never delete); a new one with the same lookup key needs `transfer_lookup_key`.

## 3. RevenueCat and App Store

Project "Feega" (`proj504fb829`). Founder configures; agent can read it with the RevenueCat tools.

| Item | Value |
|---|---|
| Webhook URL | `https://oh.feega.app/api/v1/billing/revenuecat` |
| Authorization | header `Authorization: Bearer <value of REVENUECAT_WEBHOOK_SECRET>`; the same secret under that name on Vercel |
| Entitlement | `credits` (`CREDITS_ENTITLEMENT`); an event with entitlements that do not include it is ignored |
| Offering | `credits` (`CREDITS_OFFERING`), the only one the app reads |
| Packages | the app picks the package with identifier `small`, otherwise the first one. Use `small`, `medium`, `large` |
| Products (iOS and Android, subscription group "Feega credits", period 1 month) | `app.feega.mobile.credits.s.monthly` (1,300 credits, 19.99), `app.feega.mobile.credits.m.monthly` (3,250, 49.99), `app.feega.mobile.credits.l.monthly` (6,500, 99.99) |
| Intro offer | one week free on each (as in `mobile/storekit/Feega.storekit`); a TRIAL purchase grants 300 trial credits, once per team (`store-trial:<org>`), machine only |
| App user id | the team id: `Purchases.logIn(orgId)`. A non-UUID or unknown team is answered `ignored` |
| Bundle and package | `app.feega.mobile` |

What the server does with an event (`store-credits.ts`):

| Event | Result |
|---|---|
| `INITIAL_PURCHASE`, `RENEWAL` | grant `STORE_PLAN_CREDITS[product_id]` for the period; TRIAL period grants `min(300, plan credits)` as trial credits |
| `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` | revoke that transaction (refund) |
| Every other type, `store` equal to `STRIPE`, expired period | `ignored`, answered 200 |

Duplicate transactions answer `duplicate`. The route answers 400 only for an invalid body.

### Sandbox events: what the code does today

It grants. Neither `store-credits.ts`, `store-credits-db.ts` nor the route reads `environment`; a search for `environment` and `sandbox` in those files and in the route finds nothing. A RevenueCat event with `environment: SANDBOX` for a known product, an org uuid as `app_user_id` and an unexpired period is granted exactly like a production one, through `grant_store_credits` or `grant_store_trial_credits`. Each period has its own key (`store:<org>:<period end>`), so a sandbox subscription, which renews every few minutes, can be granted several times. The webhook also does not check `FEEGA_AI_ENABLED`: credits are written while the switch is off.

Should it grant? App Review buys in the sandbox and must see it work, so yes, but not as real credits. Anyone with an Apple sandbox tester or a TestFlight build can otherwise mint credits that cost the owner machines and model calls (B1). Proposal, decision for the founder: an event with `environment` SANDBOX is granted as the trial grant (300 credits, once per team, machine only, expiring). That gives App Review a working Cloud, costs at most one trial per team, and lets no sandbox purchase pay for AI.

### Why App Review still cannot use Cloud after buying

Trace: the phone opens a project; `openHandler` in `src/lib/server/cloud-sandbox/handlers.ts` builds `allowanceOf(state, trialModeOf(trialStateOf(org)))`. `trialStateOf` calls `org_trial_state`: `paid` is `credit_purchased_net > 0`, and `monthly_credits` grants count as purchased. Paid turns trial mode off, so the allowance is `SANDBOX_ALLOWANCE[state]` from `src/lib/server/cloud/plan.ts`. A team with no Pro Cloud seat is `SoloFree` (or `FreeTeam` while the free window is open), both `onCloudPlan: false`. The first rule in `abuse.ts` is `needs_plan`. So (B2): a person who pays on the phone for a credit plan sees "needs Feega Cloud". Only a trial (credits left, nothing purchased) or a seat or a bypass team opens a machine.

Second gate (B3): the trial allowance and the free ones have `skipsAccountAge: false`: the account must be 24 h old and its email confirmed. A reviewer's fresh account gets `account_too_new` with a retry time, or `email_unconfirmed`.

Shortest path for App Review is in the last section.

Check (founder): RevenueCat dashboard, Webhooks, shows 200 for a sandbox test event; Customers shows the entitlement `credits`. Agent: `get-offering` and `list-products` read-only.

Back: remove the webhook in RevenueCat (events stop; granted credits stay); never revoke by SQL without the founder.

## 4. Saved work before credits

Goal: a stopped machine never loses work. Vercel sandboxes are not persistent: a stop keeps nothing, so everything depends on the save before the stop.

What `SANDBOX_SAVE_OUT=1` wires (`deps.ts`, `service.ts`, `backstop.ts`):

1. Stops by the user, a swap, idle, overdue, cap or credits save first (`SaveMode.Required`). Order: the GitHub autosave ref written with the App; if that fails, a private copy in the bucket `cloud-work-archives` (14 days, longer if unclaimed); if both fail the machine stays on, the creator is mailed once (`RESEND_API_KEY`), and after 6 hours (`OVERRUN_LIMIT_MS`) it is stopped with a "may be lost" mail. A stop that would lose work answers 409 with the file count.
2. Autosave every reaper tick (5 min) and, if the cron is added, every minute: at most 3 minutes lost after a pause, 6 while typing.
3. Reopen starts from the saved sha.

With it unset: stops by idle, overdue, user, swap and credits are refused when the tree is dirty (the machine stays on), and stops by cap, expiry and confirm discard the work. That is the state today, and why credits must not go on first.

Not covered: `stop-all` and `SANDBOX_KILL`. `stop-all` calls the provider stop directly with no save; it loses anything after the last autosave (up to 7 minutes). Use it only for an incident, after waiting for a reaper tick when there is time.

Steps:

| Step | Who | Check | Back |
|---|---|---|---|
| GitHub App: callback `https://oh.feega.app/api/cloud/github/callback`; permissions Contents and Pull requests write | founder | install on the test team's repo; the cloud page shows no "allow write" prompt | restore the old permissions |
| Bucket `cloud-work-archives` exists and is private | founder (Supabase Storage) | an unsigned URL answers 400 or 403 | |
| `RESEND_API_KEY` set | founder | `vercel env ls production` | |
| Set `SANDBOX_ORG_IDS=<one team>`, `SANDBOX_DAILY_CAP_USD=1`, `SANDBOX_MONTHLY_CAP_USD=3` | founder | the reaper answers JSON, not `not_configured` | unset `SANDBOX_ORG_IDS` |
| Set `SANDBOX_SAVE_OUT=1`, redeploy | founder | `/app/sandbox/<project>` shows the save bar | unset, redeploy; saved rows stay |
| Real case on the test team: edit, wait three minutes, stop the machine at the provider, reopen: the edit is there. Disconnect GitHub: the red bar appears, a private copy is made and can be downloaded | agent drives the browser, founder watches | the file is in the reopened machine | |

The older bar and wiring were never run in a browser (`agent37-migration.md`, "Not built"): this step is the first run.

## 5. What protects the owner's money

| Layer | What it is | Where | Limit |
|---|---|---|---|
| Who may open | allow list of teams | `SANDBOX_ORG_IDS`, `availabilityOf` | empty is closed |
| Plan gate | needs a trial, a seat or bypass; email confirmed; account 24 h old | `abuse.ts`, `plan.ts` | per user: 1 machine free or trial, 2 paid; per team 1 trial, 2 free, 5 paid; 4 h a day free, 8 trial, 12 paid |
| Dollar caps | per team per day and per 30 days, summed from booked sessions plus snapshots; checked at open and every reaper tick (stops the team's machines, `StopCause.Capped`) | `caps.ts`, `reaper.ts` | `SANDBOX_DAILY_CAP_USD`, `SANDBOX_MONTHLY_CAP_USD`, default 2 and 20 |
| Session length | `MAX_SESSION_MS` 4 h; idle window 5 min extended by the reaper; running 2 h logs `sandbox_running_long` | `limits.ts` | |
| Kill switch | `SANDBOX_KILL=1` refuses every open | `config.ts` | does not stop running machines; `stop-all` does, without saving |
| Anomaly flags | per user 16 h, 20 opens, 3 dollars a day; per team 32 h, 40 opens, 6 dollars | `anomaly.ts`, table `cloud_sandbox_flags` | flag only, nothing is stopped; visible in `/app/admin/stats/sandboxes` |
| Machine credits | 20 credits an hour, charged by the minute from the reaper (at most 120 minutes a tick); empty balance starts a one hour grace (`CREDITS_GRACE_MS`), then a save-first stop | `machine-billing.ts`, `charge-and-stop.ts` | prepaid balance |
| AI credits | reserve before the call at the worst case (input estimate plus `max_tokens`, at most 64,000), settle after; stale holds closed after 30 minutes | `messages-proxy.ts` | prepaid balance; per team 240 a minute and 10,000 a day, per user 90 and 4,000; only models in the price table (`isSold`); trial credits refused for AI |
| Gateway budget | Vercel dashboard, AI Gateway | founder buys credits and sets a project budget there; the code cannot |

Paths that spend without a cap, each a blocker or a decision:

1. B1: SANDBOX store events grant credits. Credits are the money.
2. B5: `SANDBOX_ORG_IDS=*` with per-team caps only. Keep the list at one team on day one. Before opening to everyone, add a total daily dollar ceiling across teams that refuses opens and stops machines.
3. B4: no alert. Caps stop spending but nobody is told. Needed before the first day: a notice to the owner (mail or Telegram) when a team hits a cap, when `credits_out_grace_started` happens, and when an anomaly is flagged. Until then the founder reads `/app/admin/stats/sandboxes` and Vercel logs at the times in section 7.
4. A save that cannot finish keeps a machine on until the 6 hour backstop: bounded, about 2 dollars on a busy machine. Accepted.
5. Hourly reconcile settles a failed settle after 30 minutes; the loss is bounded by the hold. Accepted.
6. The gateway credits and the project budget are outside the code. Empty credits make the gateway answer 402 or 429: the person reads "Feega's AI is full for today", the hold is released and the owner gets one mail a day. A budget set too high bounds nothing.
7. Trial credits: 300 per team, once, machine only, from an Apple ID's one free trial: about 15 hours, 2 to 5 dollars of Vercel time. Accepted.

Check before step 6: buy gateway credits and set the project budget (founder), set the caps in section 1, confirm the one-team list, and have the alert from B4 or the manual schedule.

Back: `SANDBOX_KILL=1` and redeploy, then `stop-all` only if needed (`curl` with `Authorization: Bearer $CRON_SECRET` to `/api/v1/cloud/sandbox/stop-all`, secret never echoed); unset `FEEGA_AI_ENABLED` for credits; revoke the provider key for an instant AI stop.

## 6. The agent on a Cloud machine

Claude Code and Codex logins cannot be done on a machine (no terminal, none on the phone). The agent that runs is Claude Code through its ACP adapter (`@agentclientprotocol/claude-agent-acp`, pinned 0.119.0 in `acp-agents.ts`), against our credits proxy, billed to the team. It is the Feega provider; no other agent is installed.

Path, file by file:

1. `service.ts` `open` mints a credential (`machine-credential.ts`, prefix `fmc_`, HMAC with `RELAY_SIGNING_SECRET`, claims sandbox id, team, opener, 20 minutes) and `credential-delivery.ts` writes it to `/vercel/.feega-credential` (mode 600) before the host starts. The reaper tick (every 5 minutes) rewrites it in every live machine. It is only issued when `FEEGA_AI_ENABLED` is on.
2. `bootstrap.ts` `hostEnv` sets `FEEGA_MACHINE_CREDENTIAL` to that path. `npx/src/cloud.ts` `accountStoreOf` then returns `machineAccountStore` (`inspect/src/host/machine-credential.ts`): the file is read on every use, no login, nothing written. The Feega provider, the credits relay and `GET /me/credits` use it as they use a session.
3. `/api/v1/ai/v1/messages`, `/count_tokens` and `/api/v1/me/credits` call `billedCaller` (`machine-auth-db.ts`): a `fmc_` bearer is verified, the sandbox row must be live and in the same team; the team is taken from the credential, never from the request. No other route accepts it: it is neither a Supabase JWT nor a `feega_` key.
4. The proxy reserves the worst case, forwards with our key, settles. Empty team: 402, "Out of Feega credits" with the buy link; the chat shows Not enough credits and the plans. Phone and browser open the same host chat, so it works at once.

Dead on stop: the row leaves running or warning, so the next call is refused; the file would lapse by itself in 20 minutes anyway. Not in the repo (outside `/vercel/app`), not in the snapshot of saved work, not in logs; the host redactor hides any `fmc_` string from agent output.

What a hostile project can do: project code runs as the same user as the host, so it can read the file or the host environment and call the proxy as the team for up to 20 minutes, or until the machine stops. It cannot reach sessions, Supabase, billing or other routes, and cannot read another team. The damage is bounded by the team balance, the per-minute and per-day limits (`LIMITS` in `abuse-policy.ts`: team 240 a minute and 10,000 a day), `SPEND_DAILY_CAP_USD` and `SPEND_MONTHLY_CAP_USD`, and the 20 minutes. The token is not hidden from the project's code more than from the host.

Cost to start, measured locally with a warm npm cache (no sandbox): installing the pinned adapter and its bundled Claude Code binary took 4.3 s and 428 MB on disk (macOS arm64; the Linux image will differ and a cold cache is slower). `baseSetupScript` now bakes it into the base image under `/vercel/feega-adapters` (`FEEGA_ADAPTER_DIR` points the host there), so the first chat installs nothing. To rebuild the base, founder only: `SANDBOX_HOST_PACKAGE=feega@<version> npm run sandbox:base`, set the printed `SANDBOX_BASE_SNAPSHOT_ID`, open one machine to check, then delete the old snapshot as the script prints. Until then a machine on the old base installs the adapter at its first chat.

Found by running the real thing: Claude Code asked for models Feega does not sell (`claude-opus-5`) and for more than 64,000 output tokens, and the proxy refused both. The host now sets the sold models and the token limit for the Feega agent (`SOLD_MODELS` in `ai-chat.ts`).

Proof without a sandbox: the real Claude Code 2.1.354 (the one the adapter 0.119.0 bundles), with a throwaway HOME and no login, was run against the real credential file, machine account store, credits relay, machine auth and `forwardMessages`, with a fake upstream answering with one Write tool call and then an end. The file changed on disk, two credit reservations were settled, and the token appeared in no output and no upstream body. Not run: the ACP layer itself and the built host process; `machine-chat.test.ts` keeps the credits path under test. The one real test left is step 4 of the first day.

## 7. First-day test

One team (the test team from step 2), smallest amounts, founder present for the whole run. Agent watches and reports; it makes no purchase.

Setup (all already done in steps 2 to 6): `SPEND_DAILY_CAP_USD=5`, `SPEND_MONTHLY_CAP_USD=20`, `OWNER_ALERT_EMAIL`, `CREDITS_SANDBOX_ORG_IDS` the test team, `SANDBOX_ORG_IDS` one team, `SANDBOX_DAILY_CAP_USD=1`, `SANDBOX_MONTHLY_CAP_USD=3`, provider key limit 5 dollars, `SANDBOX_SAVE_OUT=1` working, `FEEGA_AI_ENABLED=1` last.

| Order | Action | Expect | Look at |
|---|---|---|---|
| 1 | `GET /api/v1/me/credits` as the founder | `enabled: true`, balance 0 | response |
| 2 | Buy the 20 EUR plan on the web with the founder's own card | 2,000 credits on return; `credit_ledger` shows one grant | Stripe payments, `/api/v1/me/credits`, Supabase read |
| 3 | Open one machine, edit, wait 5 to 6 minutes | within one reaper tick a `machine_charged` log with 5 or 6 minutes; balance down by about a third of a credit a minute (20 credits an hour) | Vercel logs, credits page |
| 4 | On the new machine, open the chat from the browser and again from the phone, ask the Feega agent for one small edit | no sign-in prompt; first chat installs the adapter (note the seconds); the file changes; balance down by about 2 to 3 credits; with the balance at zero the chat says Not enough credits with the plans | credits page, provider usage, `~/.cache` size |
| 5 | Stop the machine by the button | save bar green, state stopped; reopen shows the edit | cloud page |
| 6 | Phone: sign in as the test team, the paywall shows the three plans; do not buy in production | `credit-plan` answers 200; plans match section 3 | phone, Network |
| 7 | Sandbox purchase from a TestFlight build with an Apple sandbox tester, after B1 and B2 are fixed | credits as the chosen rule gives; one grant only | RevenueCat customer, `credit_ledger` |
| 8 | With a machine open, refund the 20 EUR in Stripe | after the next hourly reconcile the grant is revoked, the balance is zero, the notice shows the stop time in local time; after one hour the machine saves and stops | credits page, logs `credits_out_grace_started`, ledger |

Watch at 10 minutes, 1 hour and the end of the day: Vercel logs for `machine_charged`, `credits_warning`, `credits_out_grace_started`, `credits_out_kept_unsaved_work`, `sandbox_reconcile`, `sandbox_running_long`, `sandbox_reap_error`; `/app/admin/stats/sandboxes` for flags and snapshot bytes; the Vercel Sandbox usage page; Stripe payments; the gateway usage page; RevenueCat customer events.

Stop rules, any one:

1. A balance moves with no machine or model use, or a grant appears that no purchase explains.
2. A grant from a SANDBOX event arrives with real credits.
3. A machine row is live more than 4 hours, or more than one is live for the team.
4. Charged minutes differ from machine time by more than 10 percent.
5. A flag in `cloud_sandbox_flags`, a cap hit, or a gateway spend above 2 dollars before the day ends.
6. Any work is lost, or a reopened machine lacks the last edit.
7. `sandbox_reap_error` more than twice in an hour, or the reaper answering anything but 200.

Stop actions in order: set the gateway project budget to 0 or remove the credits (AI stops now); set `SANDBOX_KILL=1` and redeploy; wait one reaper tick for saves, then `stop-all`; unset `FEEGA_AI_ENABLED` and redeploy. Never roll a migration back.

## Shortest path to App Review buying in the sandbox and using Cloud

Code (agent, one PR to `dev`, test first):

1. B1: read `event.environment` in `applyStoreEvent`; a SANDBOX event goes to the trial grant (300, once, machine only). One table of environment to handler, next to the model. A failing test per rule first.
2. B2: let a team holding paid credits open a machine: `onCloudPlan` true when `trialStateOf(...).paid` is true, or a rule in `allowanceOf`. Test: paid credits, no seat, opens. Also confirm it with the founder: it means a credit plan alone pays machines.
3. B3: for App Review do not change the rule; use an aged account (below). If a reviewer must create a fresh account, `skipsAccountAge` has to be true for teams with a store trial, and the confirmed-email rule stays.
4. B4: the alert on cap, credits-out and anomaly, so the day does not depend on someone reading logs.

Founder:

1. Create the demo account at least 24 hours before submitting: confirmed email, a team, a connected GitHub repo with a project, GitHub App installed with write. Put its login in the App Review notes.
2. RevenueCat: products, offering `credits`, packages, entitlement `credits`, webhook URL and the secret under `REVENUECAT_WEBHOOK_SECRET`; sandbox events on.
3. App Store Connect: the three subscriptions in group "Feega credits" with the one-week free intro offer, attached to the build; the review note says Cloud needs the demo account and a purchase in the sandbox.
4. Set `FEEGA_AI_ENABLED=1` with the gateway credits and budget in place (the credit-plan route answers 404 until then, and the phone says "not open"), and add the demo team to `SANDBOX_ORG_IDS`, then redeploy and run section 7 rows 6 and 7.

Nothing else is on the path: Stripe live objects are for web buyers and do not block the phone.

## Founder's steps

1. Vercel, project settings, Environment Variables, Production: set `SPEND_DAILY_CAP_USD=5`, `SPEND_MONTHLY_CAP_USD=20`, `OWNER_ALERT_EMAIL`, `CREDITS_SANDBOX_ORG_IDS` (demo and test team ids).
2. Same page: set `SANDBOX_ORG_IDS` to the test team, `SANDBOX_DAILY_CAP_USD=1`, `SANDBOX_MONTHLY_CAP_USD=3`, `SANDBOX_SAVE_OUT=1`.
3. Terminal: `SANDBOX_HOST_PACKAGE=feega@<current> npm run sandbox:base`, copy the printed id into `SANDBOX_BASE_SNAPSHOT_ID` on Vercel.
4. Vercel dashboard, AI Gateway, Credits: buy credits; Project, AI Gateway, Budget: set 5 dollars. No key to copy.
5. Stripe, Product catalog, live mode: run the credits setup script from section 2 and check the lookup keys exist.
6. RevenueCat dashboard, Webhooks: point to `/api/v1/billing/revenuecat` with the shared secret; Products and Offerings: the three credit plans.
7. App Store Connect, the app, In-App Purchases: add the three credit plans, status Ready to Submit.
8. Say "release" so dev goes to main, then check the Vercel Deployments tab shows it Ready.
9. Vercel, Environment Variables: set `FEEGA_AI_ENABLED=1` last, redeploy.
10. Run the first-day test (section 7) with the agent watching; stop rules decide.
11. App Store Connect, the build, App Review: submit with the demo account (24 h old) once the test is clean.

## The model upstream: Vercel AI Gateway

Default when `FEEGA_AI_UPSTREAM_KEY` is unset (`upstream.ts`, one table per kind). The proxy sends `POST https://ai-gateway.vercel.sh/v1/messages` with `Authorization: Bearer <OIDC token of the request>` (header `x-vercel-oidc-token`, env `VERCEL_OIDC_TOKEN` locally); nothing is stored or logged. Each body is rewritten: model to the gateway id, and `providerOptions.gateway` forced to `only: [<provider of the model>]` (no other provider, no model fallback; Google goes to `vertex`), `zeroDataRetention: true` only for models whose provider has it (`zeroRetention` in `src/lib/ai-models.ts`, from `has_zdr` in the public endpoints catalogue; Opus 5.6 has none today), `disallowPromptTraining: true` always; any `providerOptions`, `models` or BYOK the caller sent is dropped. Beta headers pass through.

Catalogue read on 2026-12-23 (`/v1/models`, no auth) against `model-prices.ts`, per million tokens: Opus `anthropic/claude-opus-5.6` 4 in, 20 out, 0.2 cache read, 5 cache write; Sonnet `anthropic/claude-sonnet-5.6` 2, 10, 0.1, 2.5; Haiku `anthropic/claude-haiku-5.5` 0.1, 0.5, 0.01, 0.125, and 0.5, 2.5, 0.05, 0.625 above 100,000 prompt tokens. All equal ours: no list price differs, the 15 percent holds. Differences that are not prices: the gateway lists one cache write price (the 5 minute one), ours also has a 1 hour price (8 and 4) the gateway does not list, and how it bills a 1 hour write is not documented: check the first day usage page. Regional inference costs 10 percent more at the gateway; we do not ask for a region. Fast and batch variants are not sold.

Risk to check on the first chat: a model marked `zeroRetention: true` fails with `no_zdr_providers_available` if its provider lost it. Read `https://ai-gateway.vercel.sh/v1/models/<id>/endpoints`, set it to false in `ai-models.ts`. A gateway 403 saying free tier users have no access is treated like 402: the owner is alerted and the user sees the calm full message.

Proof: `machine-claude.test.ts` (opt in: `FEEGA_REAL_CLAUDE=<path of the claude binary in the adapter install>`) runs the real Claude Code against a fake gateway through our proxy: the file is edited, every request carries the Bearer token, a gateway model id and the pinned provider, credits are reserved and settled. No real gateway call was made; streaming usage with cache fields from the real gateway is read as Anthropic's format and is first seen in the first-day test.

## A team with no credits, and the free window

With `FEEGA_AI_ENABLED` on and no credits: a Feega AI chat gets 402 "Out of Feega credits" with the buy link and the plans; a machine does not open (`Denial.NeedsPlan`, shown as an Upgrade button to billing). No machine is free in any state: free, solo and unpaid teams all carry `onCloudPlan: false`.

`FREE_CLOUD_UNTIL` unset means 2027-02-11 (`free-window.ts`). Today it gives every team the free team state: unlimited editors and seats, share links, team sharing and client previews, paid features on. It gives no machine and no AI. To close it, set `FREE_CLOUD_UNTIL` to an empty value (or a past date) on Vercel and redeploy: teams then fall back to one free editor, or unpaid when they have several; Pro subscriptions are read from the subscription, not from this date, so they do not change.

With credits on, a team with no purchased credits opens no machine, Pro included. The one hour grace is only for a machine already running when credits end. Nothing is free: no store trial (a TRIAL event grants 0 and logs `store_trial_ignored`), no signup or promo credits, no monthly credits in Pro. The one exception is `PRO_TRY_HOURS` (5): a Pro team gets 5 machine hours once, as machine-only trial credits under `pro-try:<org>`, never for AI. Old ledger rows before 2026-12-01 count for nothing (migration `20261226100000_credits_new_product_only.sql`).

## Spare machines (Agent37 only, off by default)

`SANDBOX_SPARES` keeps up to 2 sleeping Agent37 machines pre-created from the current template and region, ready to be renamed and woken when a project opens. Apply `supabase/migrations/20261230200000_cloud_spare_machines.sql` first.

- Turn on: set `SANDBOX_SPARES=1` (max `2`) and redeploy.
- Turn off: set `SANDBOX_SPARES=0` or unset it and redeploy; the next reaper tick drops and removes every spare.
- Cost: about $0.80 a month for one asleep machine.

## Models of other makers (off by default)

`FEEGA_AI_MODELS=all` (with credits on) lets the proxy sell the GPT, Gemini, DeepSeek and GLM models of `src/lib/ai-models.ts` on `/api/v1/ai/v1/chat/completions`, priced from the gateway catalogue plus 15 percent. A model with several allowed hosts goes to the cheapest one first, and the others are the fallback. The charge is the cost the gateway reports plus 15 percent. The hold, the shown edit price and a reply with no reported cost use the dearest of the catalogue and those hosts. A model with no price, or a price that moved more than 2x, is not sold. Unset, nothing changes. The editor launches OpenCode (`opencode acp`) on the relay for a chat whose picked model is not Claude, and the model picker groups the models by maker with about what an edit costs. The credits endpoint returns `edits` only when this is on.

Base image: it now also installs `opencode-ai@1.19.6` (MIT), and the release image (`scripts/cloud-image/build.ts`) installs and checks the same version. To rebuild, the same command as for the adapters in the steps above, run by the owner: `npx tsx scripts/sandbox-base.ts`.
