import type { RequestHandler } from './$types';
import { settledHandler } from '$lib/server/cloud-sandbox/settled-handler';

export const config = { maxDuration: 60 };

export const POST: RequestHandler = ({ request }) => settledHandler(request);
