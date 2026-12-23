import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { machineAuth } from '$lib/server/cloud-sandbox/machine-auth-db';
import { leaseHandler } from '$lib/server/cloud-sandbox/machine-lease';

const HTTP_UNAVAILABLE = 503;

export const POST: RequestHandler = async ({ request }) => {
  const deps = sandboxDeps();

  return deps ? leaseHandler(request, { auth: machineAuth(), deps }) : json({ error: 'sandbox_not_configured' }, { status: HTTP_UNAVAILABLE });
};
