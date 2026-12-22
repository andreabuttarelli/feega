import { fail, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { PLAN, topUpFor } from '$lib/credit-ladder';
import { generateApiKey } from '$lib/server/cli-auth';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RequestEvent } from '@sveltejs/kit';
import { orgBillingById } from '$lib/server/org-billing';
import { portalLink } from '$lib/server/billing-links';
import { billingGrantsReady } from '$lib/server/billing-readiness';
import { BILLING_PATH, checkoutReturnUrls } from '$lib/billing-path';
import { listMemberships, memberRole } from '$lib/server/repos/orgs';
import { can, OrgAction } from '$lib/org-roles';
import { chooseOrg, ORG_COOKIE } from '$lib/server/tenancy/context';
import type { Db } from '$lib/server/db/client';
import { appOrigin } from '$lib/server/app-url';
import { editorCount } from '$lib/server/team/seat-billing';
import { TRIAL_DAYS } from '$lib/server/subscription/entitlements';
import { Channel } from '$lib/server/subscription/paid-source';
import { sellingBlock } from '$lib/server/subscription/paid-source-db';

const stripeApi = () => import('$lib/server/stripe');

const OWNER_ROLE = 'owner';

type OwnerScope = { orgId: string; email: string | undefined };

async function chosenMembership({ cookies, locals: { supabase } }: RequestEvent) {
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return null;

  const membership = chooseOrg(await listMemberships(supabase as Db, user.id), cookies.get(ORG_COOKIE) ?? null);
  return membership ? { membership, user } : null;
}

async function orgIdOf(event: RequestEvent): Promise<string | null> {
  return (await chosenMembership(event))?.membership.org.id ?? null;
}

async function ownerScope(event: RequestEvent): Promise<OwnerScope | null> {
  const chosen = await chosenMembership(event);
  if (!chosen) return null;

  const { membership, user } = chosen;
  if (membership.role !== OWNER_ROLE) return null;

  return { orgId: membership.org.id, email: user.email };
}

async function ownedOrgId(event: RequestEvent): Promise<string | null> {
  return (await ownerScope(event))?.orgId ?? null;
}

const billingUrl = (event: RequestEvent) => `${appOrigin(event.url)}${BILLING_PATH}`;

const FEEDBACK: Record<string, string> = {
  too_expensive: 'too_expensive',
  unused: 'unused',
  missing_features: 'missing_features',
  switched_service: 'switched_service',
  other: 'other'
};

type Ev = RequestEvent;

export async function billingPortal(event: Ev) {
  const orgId = await ownedOrgId(event);
  if (!orgId) return fail(403, { billingError: 'Owner only' });
  const data = await event.request.formData();
  const flowRaw = String(data.get('flow') ?? 'invoices');
  const flow = flowRaw === 'payment_method' ? flowRaw : undefined;

  const link = await portalLink(await orgBillingById(event.locals.supabase, orgId), {
    returnUrl: billingUrl(event),
    flow
  });
  if (link.refusal === 'no_org_billing') return fail(404, { billingError: 'Organization not found' });
  if (link.refusal === 'no_customer') {
    return fail(400, { billingError: 'No billing account yet' });
  }
  if (link.refusal) return fail(500, { billingError: link.message || 'Could not open billing' });

  throw redirect(303, link.url);
}

const PURCHASES_NOT_READY = 'Purchases open soon.';

const MANAGED_IN_STORE = 'Subscribed in the App Store or Google Play. Manage it there.';

export async function subscribe(event: Ev) {
  const owner = await ownerScope(event);
  if (!owner) return fail(403, { billingError: 'Owner only' });
  const { orgId, email } = owner;
  const { supabase } = event.locals;
  if (!(await billingGrantsReady(supabase))) return fail(409, { billingError: PURCHASES_NOT_READY });

  const billing = await orgBillingById(supabase, orgId);
  if (!billing) return fail(404, { billingError: 'Organization not found' });
  if (billing.subscriptionId) return fail(409, { billingError: 'Already subscribed.' });
  if (await sellingBlock(supabase as Db, orgId, Channel.Web)) return fail(409, { billingError: MANAGED_IN_STORE });

  const { subscriptionPriceId, ensureOrgCustomer, createSubscriptionCheckout, hadSubscription } = await stripeApi();
  let checkoutUrl: string;
  try {
    const priceId = await subscriptionPriceId();
    if (!priceId) {
      return fail(400, { billingError: 'The plan is not configured yet.' });
    }
    const customerId = await ensureOrgCustomer({
      id: billing.orgId,
      name: billing.orgName,
      stripe_customer_id: billing.customerId
    }, email);
    checkoutUrl = await createSubscriptionCheckout({
      customerId,
      orgId: billing.orgId,
      priceId,
      credits: PLAN.credits,
      quantity: await editorCount(supabase as Db, orgId),
      trialDays: (await hadSubscription(customerId)) ? undefined : TRIAL_DAYS,
      ...checkoutReturnUrls(billingUrl(event))
    });
  } catch (e) {
    return fail(500, { billingError: e instanceof Error ? e.message : 'Could not start the subscription' });
  }
  throw redirect(303, checkoutUrl);
}

export async function applyRetention(event: Ev) {
  const orgId = await ownedOrgId(event);
  if (!orgId) return fail(403, { billingError: 'Owner only' });
  const coupon = env.STRIPE_RETENTION_COUPON;
  if (!coupon) return fail(400, { billingError: 'Retention offer is not configured.' });

  const billing = await orgBillingById(event.locals.supabase, orgId);
  if (!billing?.subscriptionId) return fail(400, { billingError: 'No active subscription.' });

  try {
    const { applyRetentionCoupon } = await stripeApi();
    await applyRetentionCoupon(billing.subscriptionId, coupon);
  } catch (e) {
    return fail(500, { billingError: e instanceof Error ? e.message : 'Could not apply the offer' });
  }
  return { retentionApplied: true };
}

export async function cancelPlan(event: Ev) {
  const orgId = await ownedOrgId(event);
  if (!orgId) return fail(403, { billingError: 'Owner only' });
  const data = await event.request.formData();
  const reason = String(data.get('reason') ?? '');
  const comment = String(data.get('explanation') ?? '').trim();

  const billing = await orgBillingById(event.locals.supabase, orgId);
  if (!billing?.subscriptionId) return fail(400, { billingError: 'No active subscription.' });

  let endsAt: string | null = null;
  try {
    const { cancelSubscriptionAtPeriodEnd } = await stripeApi();
    ({ endsAt } = await cancelSubscriptionAtPeriodEnd(billing.subscriptionId, {
      feedback: FEEDBACK[reason],
      comment
    }));
  } catch (e) {
    return fail(500, { billingError: e instanceof Error ? e.message : 'Could not cancel the plan' });
  }
  return { canceled: true, endsAt };
}

export async function buyOneTime(event: Ev) {
  const owner = await ownerScope(event);
  if (!owner) return fail(403, { billingError: 'Owner only' });
  const { orgId, email } = owner;
  const { supabase } = event.locals;
  if (!(await billingGrantsReady(supabase))) return fail(409, { billingError: PURCHASES_NOT_READY });

  const topUp = topUpFor(Number((await event.request.formData()).get('credits') ?? ''));
  if (!topUp) return fail(400, { billingError: 'Unknown top-up' });

  const billing = await orgBillingById(supabase, orgId);
  if (!billing) return fail(404, { billingError: 'Organization not found' });

  let checkoutUrl: string;
  try {
    const { ensureOrgCustomer, createOneTimeCreditCheckout } = await stripeApi();
    const customerId = await ensureOrgCustomer({
      id: billing.orgId,
      name: billing.orgName,
      stripe_customer_id: billing.customerId
    }, email);
    checkoutUrl = await createOneTimeCreditCheckout({
      customerId,
      orgId: billing.orgId,
      price: topUp.price,
      credits: topUp.credits,
      currency: topUp.currency,
      ...checkoutReturnUrls(billingUrl(event))
    });
  } catch (e) {
    return fail(500, { billingError: e instanceof Error ? e.message : 'Could not start the purchase' });
  }
  throw redirect(303, checkoutUrl);
}

export async function createApiKey(event: Ev) {
  const data = await event.request.formData();
  const name = String(data.get('key_name') ?? '').trim() || 'API Key';
  const writeAccess = String(data.get('write') ?? '') === 'true';

  const orgId = await orgIdOf(event);
  if (!orgId) return fail(404, { apiKeyError: 'Project not found' });
  const { supabase } = event.locals;

  const { raw, hash, prefix } = await generateApiKey();
  const scopes = writeAccess ? ['read', 'write'] : ['read'];

  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return fail(401, { apiKeyError: 'Not authenticated' });

  const role = await memberRole(supabase as Db, { orgId, userId: user.id });
  if (!role || !can(role, OrgAction.ManageApiKeys)) return fail(403, { apiKeyError: 'Your role cannot create API keys' });

  const { error } = await supabase
    .from('api_keys')
    .insert({ org_id: orgId, user_id: user.id, name, key_hash: hash, key_prefix: prefix, scopes });

  if (error) return fail(500, { apiKeyError: error.message });

  return { apiKeyCreated: true, apiKeyRaw: raw, apiKeyName: name };
}

export async function revokeApiKey(event: Ev) {
  const id = String((await event.request.formData()).get('key_id') ?? '');
  if (!id) return fail(400, { apiKeyError: 'Missing key ID' });

  const orgId = await orgIdOf(event);
  if (!orgId) return fail(404, { apiKeyError: 'Project not found' });

  const { data: revoked, error } = await event.locals.supabase.from('api_keys').delete().eq('id', id).eq('org_id', orgId).select('id');
  if (error) return fail(500, { apiKeyError: error.message });
  if (!revoked?.length) return fail(404, { apiKeyError: 'Key not found, or not yours to revoke' });

  return { apiKeyRevoked: true };
}
