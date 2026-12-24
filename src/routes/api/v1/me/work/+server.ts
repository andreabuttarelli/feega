import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { workHandler } from '$lib/server/cloud-machine/work';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { machineAuth } from '$lib/server/cloud-sandbox/machine-auth-db';

const HTTP_UNAVAILABLE = 503;

export const config = { maxDuration: 800 };

export const POST: RequestHandler = async ({ request }) => {
  const deps = sandboxDeps();

  return deps ? workHandler(request, { auth: machineAuth(), deps }) : json({ error: 'sandbox_not_configured' }, { status: HTTP_UNAVAILABLE });
};
