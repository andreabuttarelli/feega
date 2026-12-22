import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { creditLedger, planLedger } from '$lib/server/ai-credits/ledger-db';
import { planInvoices } from '$lib/server/ai-credits/plan-deps';
import { verifyPlanCheckout } from '$lib/server/ai-credits/plan-invoices';
import { verifyCheckout } from '$lib/server/ai-credits/checkout-credits';
import { checkoutSource } from '$lib/server/ai-credits/stripe-checkouts';

const HTTP_BAD_REQUEST = 400;
const HTTP_BAD_GATEWAY = 502;

export const POST: RequestHandler = async ({ request }) => {
  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  const { session_id: sessionId } = (await request.json().catch(() => ({}))) as { session_id?: unknown };
  if (typeof sessionId !== 'string' || !sessionId.startsWith('cs_')) {
    return json({ error: 'invalid_input' }, { status: HTTP_BAD_REQUEST });
  }

  try {
    const { stripe } = await import('$lib/server/stripe');
    const checkout = { sessionId, orgId: call.orgId };
    const paid = (await verifyCheckout(checkoutSource(stripe()), creditLedger(), checkout)) || (await verifyPlanCheckout(await planInvoices(), planLedger(), checkout));

    return json({ paid });
  } catch (e) {
    return json({ error: 'stripe_unavailable', message: e instanceof Error ? e.message : undefined }, { status: HTTP_BAD_GATEWAY });
  }
};
