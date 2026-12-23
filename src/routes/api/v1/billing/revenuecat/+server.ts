import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { revenueCatAuthorized } from '$lib/server/subscription/revenuecat-auth';
import { applyStoreEvent, StoreOutcome } from '$lib/server/subscription/store-credits';
import { storeCreditsPort } from '$lib/server/subscription/store-credits-db';
import type { RequestHandler } from './$types';

const USE_PATH = 'src/routes/api/v1/billing/revenuecat';
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const SEPARATOR = ',';

const sandboxOrgs = (): ReadonlySet<string> => new Set((env.CREDITS_SANDBOX_ORG_IDS ?? '').split(SEPARATOR).map((id) => id.trim()).filter(Boolean));

export const POST: RequestHandler = async ({ request }) => {
  if (!revenueCatAuthorized(request, env.REVENUECAT_WEBHOOK_SECRET)) {
    return new Response('Unauthorized', { status: HTTP_UNAUTHORIZED });
  }

  const payload = await request.json().catch(() => null);
  const use = SERVICE_ROLE_USES.find((candidate) => candidate.path.startsWith(USE_PATH))!;
  const outcome = await applyStoreEvent(storeCreditsPort(createServiceRoleDb(use) as unknown as SupabaseClient), payload, sandboxOrgs());

  return json({ outcome }, { status: outcome === StoreOutcome.Invalid ? HTTP_BAD_REQUEST : HTTP_OK });
};
