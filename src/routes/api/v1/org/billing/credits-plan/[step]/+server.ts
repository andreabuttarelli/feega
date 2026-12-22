import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkApiKeyWriteAccess, openOrg } from '$lib/server/cli-auth';
import { mayBill, orgBillingById, type OrgBilling } from '$lib/server/org-billing';
import type { Db } from '$lib/server/db/client';
import { BILLING_PATH, checkoutReturnUrls } from '$lib/billing-path';
import { appOrigin } from '$lib/server/app-url';
import { planForId } from '$lib/credit-plans';
import { notOffered, offered } from '$lib/server/ai-credits/proxy-env';
import { planDeps } from '$lib/server/ai-credits/plan-deps';
import { storePlanActive } from '$lib/server/ai-credits/store-plan';
import { NoPrice } from '$lib/server/ai-credits/stripe-plans';
import { PlanRefusal, PlanRefused, cancelPlan, changePlan, resumePlan, startPlan, type PlanDeps } from '$lib/server/ai-credits/plan-subscription';
import { Currency } from '../../../../../../../../packages/pricing/src/currency';
import { resolveCurrency, signalsOfHeaders } from '../../../../../../../../packages/pricing/src/resolve';

const HTTP_BAD_REQUEST = 400;
const HTTP_PAYMENT_REQUIRED = 402;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_BAD_GATEWAY = 502;
const STRIPE_CARD_ERROR = 'StripeCardError';

enum Step {
  Subscribe = 'subscribe',
  Change = 'change',
  Cancel = 'cancel',
  Resume = 'resume'
}

type Context = { deps: PlanDeps; orgId: string; billing: OrgBilling; email: string | undefined; body: { plan?: unknown; currency?: unknown }; request: Request; url: URL };

const SELLING: ReadonlySet<Step> = new Set([Step.Subscribe, Step.Change]);

const planOf = (body: Context['body']) => planForId(body.plan);

async function chargeCurrency({ request, body, billing }: Context): Promise<Currency> {
  const { customerCurrency } = await import('$lib/server/stripe');
  const billed = billing.customerId ? await customerCurrency(billing.customerId) : null;
  const signals = signalsOfHeaders(request.headers);

  return resolveCurrency({ ...signals, explicit: typeof body.currency === 'string' ? body.currency : signals.explicit, billed, available: [Currency.Eur, Currency.Usd] });
}

const STEPS: Record<Step, (context: Context) => Promise<Record<string, unknown>>> = {
  [Step.Subscribe]: async (context) => {
    const plan = planOf(context.body);
    if (!plan) {
      throw new PlanRefused(PlanRefusal.UnknownPlan);
    }

    const { ensureOrgCustomer } = await import('$lib/server/stripe');
    const { billing, orgId, url } = context;
    const customerId = await ensureOrgCustomer({ id: billing.orgId, name: billing.orgName, stripe_customer_id: billing.customerId }, context.email);
    const currency = await chargeCurrency(context);
    const link = await startPlan(context.deps, { orgId, customerId, plan, currency, ...checkoutReturnUrls(`${appOrigin(url)}${BILLING_PATH}`) });

    return { url: link, currency };
  },
  [Step.Change]: async (context) => {
    const plan = planOf(context.body);
    if (!plan) {
      throw new PlanRefused(PlanRefusal.UnknownPlan);
    }

    return { ...(await changePlan(context.deps, context.orgId, plan)) };
  },
  [Step.Cancel]: async (context) => {
    await cancelPlan(context.deps, context.orgId);

    return {};
  },
  [Step.Resume]: async (context) => {
    await resumePlan(context.deps, context.orgId);

    return {};
  }
};

const isStep = (value: string): value is Step => value in STEPS;

const isCardError = (e: unknown): boolean => (e as { type?: string })?.type === STRIPE_CARD_ERROR;

export const POST: RequestHandler = async ({ request, params, url }) => {
  if (!isStep(params.step)) {
    return json({ error: 'not_found' }, { status: HTTP_NOT_FOUND });
  }
  if (SELLING.has(params.step) && !offered()) {
    return notOffered();
  }

  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  const { supabase, user, orgId, apiKey } = call;
  const readOnly = checkApiKeyWriteAccess(apiKey);
  if (readOnly) {
    return readOnly;
  }

  const body = (await request.json().catch(() => ({}))) as Context['body'];
  if (params.step === Step.Subscribe && !planOf(body)) {
    return json({ error: 'invalid_input' }, { status: HTTP_BAD_REQUEST });
  }
  if (!(await mayBill(supabase, orgId, user.id))) {
    return json({ error: 'not_org_owner' }, { status: HTTP_FORBIDDEN });
  }

  const billing = await orgBillingById(supabase, orgId);
  if (!billing) {
    return json({ error: 'no_org_billing' }, { status: HTTP_NOT_FOUND });
  }

  if (SELLING.has(params.step) && (await storePlanActive(supabase as unknown as Db, orgId))) {
    return json({ error: 'managed_in_store' }, { status: HTTP_CONFLICT });
  }

  try {
    const deps = await planDeps(supabase as unknown as Db);

    return json({ ok: true, ...(await STEPS[params.step]({ deps, orgId, billing, email: user.email, body, request, url })) });
  } catch (e) {
    if (e instanceof PlanRefused) {
      return json({ error: e.refusal }, { status: HTTP_CONFLICT });
    }
    if (e instanceof NoPrice) {
      return json({ error: 'subscriptions_not_configured' }, { status: HTTP_CONFLICT });
    }
    if (isCardError(e)) {
      return json({ error: 'payment_failed' }, { status: HTTP_PAYMENT_REQUIRED });
    }
    console.error('[credits-plan] failed', params.step, orgId, e);

    return json({ error: 'stripe_unavailable' }, { status: HTTP_BAD_GATEWAY });
  }
};
