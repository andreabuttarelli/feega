import type { RequestHandler } from './$types';
import { reapHandler } from '$lib/server/cloud-sandbox/cron';

export const GET: RequestHandler = ({ request }) => reapHandler(request);
