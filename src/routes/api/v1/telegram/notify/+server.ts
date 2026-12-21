import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cronAuthorized } from '$lib/server/cron-auth';
import { notifyAll } from '$lib/server/telegram/notify';
import { live } from '$lib/server/telegram/runtime';

const UNAUTHORIZED = 401;

export const GET: RequestHandler = async ({ request }) => {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  return json(await notifyAll(live()));
};
