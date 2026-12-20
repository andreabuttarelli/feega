import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { openOrg } from '$lib/server/cli-auth';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH } from '$lib/billing-path';
import { creditLedger } from '$lib/server/ai-credits/ledger-db';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';

const DEFAULT_UPSTREAM = 'https://api.anthropic.com';

export const POST: RequestHandler = async ({ request, url }) => {
  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  return forwardMessages(request, call.orgId, {
    ledger: creditLedger(),
    send: fetch,
    upstream: { url: env.FEEGA_AI_UPSTREAM_URL || DEFAULT_UPSTREAM, key: env.FEEGA_AI_UPSTREAM_KEY ?? '' },
    newId: () => crypto.randomUUID(),
    buyUrl: `${appOrigin(url)}${BILLING_PATH}`
  });
};
