import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readStripeWebhook } from '$lib/server/stripe';
import { revenueOf } from '$lib/server/revenue-events';
import { captureForOrg, orgIdentify } from '$lib/server/core-usage';
import { handleStripeEvent, WebhookOutcome } from '$lib/server/subscription/webhook';
import { webhookDeps } from '$lib/server/subscription/webhook-effects';

const HTTP_BAD_REQUEST = 400;
const HTTP_SERVER_ERROR = 500;

export const POST: RequestHandler = async ({ request, url }) => {
  const event = readStripeWebhook(await request.text(), request.headers.get('stripe-signature'));
  if (!event) {
    return json({ error: 'invalid_signature' }, { status: HTTP_BAD_REQUEST });
  }

  let outcome: WebhookOutcome;
  try {
    outcome = await handleStripeEvent(event, webhookDeps(url));
  } catch (e) {
    console.error('[stripe-webhook] event not handled, Stripe retries', event.id, event.type, e);

    return json({ error: 'not_handled' }, { status: HTTP_SERVER_ERROR });
  }
  if (outcome === WebhookOutcome.Duplicate) {
    return json({ ok: true, duplicate: true });
  }

  const revenue = revenueOf(event);
  if (!revenue) {
    return json({ ok: true });
  }

  captureForOrg(revenue.orgId, revenue.event, revenue.props);
  if (revenue.props.plan) {
    orgIdentify(revenue.orgId, { plan: revenue.props.plan });
  }
  return json({ ok: true });
};
