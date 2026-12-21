# 0005 Store subscriptions: RevenueCat, one `pro` entitlement per org

## Status

Proposed, 2026-12-20. Server side in a PR to `dev`; mobile side on `mobile-app-v0`. Nothing deployed, migration not applied.

## Context

The mobile app must sell Pro through the App Store and Google Play. Web billing is per org, only developer seats pay, and Stripe is read through the Stripe Sync Engine tables (`billing_subscriptions`). Apple and Google forbid linking to the web checkout from inside the app, and one org must never pay twice.

## Decision

1. **Identity.** The RevenueCat `app_user_id` is the org id. The app calls `Purchases.logIn(orgId)` right after the Supabase login and before the paywall can open, so a purchase is never anonymous and the entitlement is per org like Stripe.
2. **One entitlement, `pro`.** Same meaning as a paid Stripe seat. A store subscription counts as one editor.
3. **Stripe to RevenueCat.** RevenueCat's native Stripe integration reads our Stripe account. Checkout and the subscription carry `metadata.app_user_id = orgId` (and `client_reference_id`), the metadata key set in the RevenueCat Stripe app.
4. **RevenueCat to Feega.** `POST /api/v1/billing/revenuecat`, authorized by `Authorization: Bearer $REVENUECAT_WEBHOOK_SECRET`, writes `billing_store_subscriptions` (one row per org, RLS select by `auth_org_ids()`, writes only by service role). Events with `store = STRIPE` are ignored: Stripe is already read from its own tables, so a web subscription is never counted twice.
5. **Idempotency.** A row keeps `last_event_id` and `last_event_at_ms`. An event not newer than the row is a duplicate or arrived late, and changes nothing.
6. **One place decides.** `paid-source.ts` holds the sources (`web`, `store`) in a table. `entitlementOfSources` picks the paying source (web first), and `sellingBlockedBy(channel)` says whether a channel may sell: the store paywall is blocked by an active web subscription, the web checkout by an active store one. `billing_subscriptions` stays Stripe-only; the store table is read next to it, not unioned into it, because the view carries Stripe-specific columns (price, quantity, schedule).
7. **No double billing.** The paywall shows "managed on web" when `GET /api/v1/billing/entitlement` reports `source = web`. The web checkout refuses with `managed_in_store` when the org has an active store subscription.
8. **Mobile.** Paywall screen from Settings and from any Pro gate (`useProGate`); the free app is never gated. Offerings, purchase and restore through `react-native-purchases`. In Expo Go the SDK runs in Browser Mode with a Test Store key; without that key the app skips purchases. On web (`Platform.OS === 'web'`) purchases are unavailable.

## Consequences

- Cloud plan and seat code still read Stripe only (`cloudSeatsOf`, `plan.ts`). A store subscription grants `pro` at the entitlement endpoint; wiring it into Cloud limits is a separate decision.
- Stripe subscriptions created before this change carry no `app_user_id` metadata. They stay correct for Feega (read from Stripe) but do not appear as RevenueCat entitlements until backfilled.
- A `TRANSFER` event moves a row between two orgs only when the donor org already holds it.
- `database.types.ts` is not regenerated until the migration is applied; the store reads through an untyped client.
