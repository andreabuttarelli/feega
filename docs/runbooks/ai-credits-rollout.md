# AI credits and machine charges rollout

Part of the switch-on checklist, step 9, in `docs/specs/agent37-migration.md`. Switch on after saving works (its step 10).

Everything is off until `FEEGA_AI_ENABLED` is set. With it unset, the billing page, the API and the sandboxes behave as before, and every query tolerates the migrations not being applied.

## 1. Migrations, in this order

Apply with `lock_timeout` and `statement_timeout` set; check `pg_stat_activity` first. Each file sets them already.

| Order | File | Adds |
|---|---|---|
| 1 | `20261220120000_feega_ai_credits.sql` | `debit_credits`, `grant_checkout_credits` |
| 2 | `20261222145000_feega_ai_credit_holds.sql` | credit holds (reserve, settle) |
| 3 | `20261223120000_feega_monthly_credits.sql` | monthly and extra buckets, `org_credit_buckets` |
| 4 | `20261223130000_feega_addon_subscriptions.sql` | `billing_addon_subscriptions` |
| 5 | `20261223140000_feega_machine_charges.sql` | `charged_minutes`, `credits_out_at` on `cloud_sandboxes` |
| 6 | `20261224100000_credits_by_period.sql` | `period_key` on grants; Pro credits are owed per billing period, not per invoice |
| 7 | `20261224110000_store_credits_by_period.sql` | `grant_store_credits`: App Store upgrades grant the difference, renewals in full |
| 8 | `20261225100000_store_trial_credits.sql` | `grant_store_trial_credits`: one trial grant per team |
| 9 | `20261225110000_trial_credits_machine_only.sql` | trial credits pay machines only; `org_trial_state`, `machine_spendable` |

Then `node scripts/schema-drift-check.mjs`.

## 2. Stripe

Test first, never live before the checks pass.

```
STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup-prices.mjs
```

A live key needs `--live`. The script creates the `feega_ai_credits` product and its monthly prices (20, 50, 100 in eur and usd). Set the printed price ids in the app environment.

## 3. Variables

| Variable | Effect |
|---|---|
| `FEEGA_AI_ENABLED` | Turns on credit plans, machine charging, the grace period and the stop |
| `SANDBOX_SAVE_OUT` | `1` saves work out before a machine stops; credits-out stops wait for it |
| `SPEND_DAILY_CAP_USD`, `SPEND_MONTHLY_CAP_USD` | Global cap in dollars for machines and AI together; unset means nothing starts |
| `OWNER_ALERT_EMAIL` | Where cap and spend alerts go; unset sends none |
| `CREDITS_SANDBOX_ORG_IDS` | Teams that receive credits from App Store sandbox and TestFlight purchases |
| `SANDBOX_PROVIDER` | Machine rate: Vercel 20 credits an hour, Agent37 5 |

## 4. Check

1. Billing page shows the plans; buy one on test; credits land.
2. `/api/v1/me/credits` returns `balance`, `monthly`, `plan`.
3. Open a sandbox; within five minutes the credits page shows machine use.
4. Set the balance to zero on a test org: the notice appears on the page and in the editor with the stop time in your local time; after one hour the machine saves out and stops.
5. With credits out, a write route answers 403 `read_only`; export stays open.

## 5. Go back

1. Unset `FEEGA_AI_ENABLED` and redeploy. Charging, notices and the stop end; the page returns to the old one.
2. Machines waiting on credits keep `credits_out_at`; it is ignored while off.
3. Never roll a migration back after it was applied; migrations are immutable. Leave them in place.
