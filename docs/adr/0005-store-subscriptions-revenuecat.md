# 0005 Store credit plans: RevenueCat, credits per team

## Status

Accepted, 2026-12-22. Replaces the first version, which sold Pro in the stores. Server side builds on the credit ledger of PR #3919 (`grant_monthly_credits`, `revoke_monthly_credits`). Nothing deployed.

## Context

The phone app must sell through the App Store and Google Play. Apple and Google forbid linking to the web checkout from inside the app. Pro (an editor seat) is bought by the team on the web only: nothing bought in the app adds an editor. What the stores sell is a monthly credit plan. One credit balance pays for AI and for machines, and belongs to the whole team.

## Decision

1. **Identity.** The RevenueCat `app_user_id` is the org id. The app calls `Purchases.logIn(orgId)` right after the Supabase login, before any purchase.
2. **Products.** `app.feega.mobile.credits.s.monthly`, `.m.monthly`, `.l.monthly` grant 1,300, 3,250 and 6,500 credits a month. Entitlement `credits`, offering `credits`, packages `small`, `medium`, `large`. Prices come from the store, never from the app or the server. The store prices are 25 % above the web and give 35 % fewer credits.
3. **RevenueCat to Feega.** `POST /api/v1/billing/revenuecat`, authorized by `Authorization: Bearer $REVENUECAT_WEBHOOK_SECRET`. `INITIAL_PURCHASE` and `RENEWAL` call `grant_monthly_credits(org, credits, 'rc:' || transaction_id, period_end)`. The key is the store transaction id, so a repeated event grants nothing. A `CANCELLATION` whose reason is `CUSTOMER_SUPPORT` (a refund) calls `revoke_monthly_credits('rc:' || transaction_id, 1, 1)`, which takes back only what that grant gave and is still unspent. Any other cancellation changes nothing: no further grant comes, and the granted credits end with the period. Events with `store = STRIPE` are ignored.
4. **One channel at a time.** A team with a web credit plan cannot buy one in the app, and the other way round. The web credit-plan route refuses `subscribe` and `change` with `managed_in_store` while an unexpired store grant exists. `GET /api/v1/billing/credit-plan?org=` says `managedOn` (`web`, `store` or none) and `canBuy` to the app.
5. **Mobile.** The purchase entry shows only when a store is present, the `credits` offering has packages, and the team has no web plan. Before buying, the screen says the balance is shared by the whole team. A team with a web plan sees "managed on the web", with no link and no price. Restore is on the same screen. Without a product the entry is absent, so the app can ship before purchases are ready. On web (`Platform.OS === 'web'`) purchases are unavailable; in Expo Go the SDK runs in Browser Mode with a Test Store key.

## Consequences

- The `billing_store_subscriptions` table and `entitlement` endpoint of the first version are no longer read or written. The table stays, as migrations are immutable.
- A store plan never counts as an editor seat. Cloud seat and Pro code still read Stripe only.
- A `TRANSFER` event is not handled: credits stay with the org that bought them.
- Compute plans, when they come, take the same path with their own products.
