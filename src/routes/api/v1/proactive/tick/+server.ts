import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { cronAuthorized } from '$lib/server/cron-auth';
import { tickDeps } from '$lib/server/proactive/live';
import { switchedOn } from '$lib/server/proactive/rules';
import { tickProactive } from '$lib/server/proactive/tick';

const HTTP_UNAUTHORIZED = 401;

export const config = { maxDuration: 300 };

export const GET: RequestHandler = async ({ request }) => {
  if (!cronAuthorized(request)) {
    return json({ error: 'unauthorized' }, { status: HTTP_UNAUTHORIZED });
  }

  return json(switchedOn(env) ? await tickProactive(tickDeps()) : { on: false });
};
