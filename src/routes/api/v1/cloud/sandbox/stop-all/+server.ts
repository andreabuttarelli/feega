import type { RequestHandler } from './$types';
import { stopAllHandler } from '$lib/server/cloud-sandbox/cron';

export const GET: RequestHandler = ({ request }) => stopAllHandler(request);
export const POST: RequestHandler = ({ request }) => stopAllHandler(request);
