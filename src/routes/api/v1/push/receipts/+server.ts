import { json } from '@sveltejs/kit';
import { cronAuthorized } from '$lib/server/cron-auth';
import { PushUnavailable } from '$lib/server/push/push-owner';
import { readReceipts } from '$lib/server/push/receipts';
import { liveReceipts } from '$lib/server/push/runtime';
import type { RequestHandler } from './$types';

const UNAUTHORIZED = 401;

export const GET: RequestHandler = async ({ request }) => {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  try {
    return json(await readReceipts(liveReceipts()));
  } catch (error) {
    if (error instanceof PushUnavailable) {
      return json({ checked: 0, removed: 0 });
    }
    throw error;
  }
};
