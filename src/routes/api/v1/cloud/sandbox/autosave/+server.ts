import type { RequestHandler } from './$types';
import { autosaveHandler } from '$lib/server/cloud-sandbox/cron';

export const config = { maxDuration: 300 };

export const GET: RequestHandler = ({ request }) => autosaveHandler(request);
