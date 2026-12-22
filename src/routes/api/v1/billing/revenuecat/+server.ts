import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { revenueCatAuthorized } from '$lib/server/subscription/revenuecat-auth';
import { applyStoreEvent, WebhookOutcome } from '$lib/server/subscription/store-subscription';
import { storeSubscriptionPort } from '$lib/server/subscription/store-subscription-db';
import type { RequestHandler } from './$types';

const USE_PATH = 'src/routes/api/v1/billing/revenuecat';
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;

export const POST: RequestHandler = async ({ request }) => {
  if (!revenueCatAuthorized(request, env.REVENUECAT_WEBHOOK_SECRET)) {
    return new Response('Unauthorized', { status: HTTP_UNAUTHORIZED });
  }

  const payload = await request.json().catch(() => null);
  const use = SERVICE_ROLE_USES.find((candidate) => candidate.path.startsWith(USE_PATH))!;
  const outcome = await applyStoreEvent(storeSubscriptionPort(createServiceRoleDb(use) as unknown as SupabaseClient), payload);

  return json({ outcome }, { status: outcome === WebhookOutcome.Invalid ? HTTP_BAD_REQUEST : HTTP_OK });
};
