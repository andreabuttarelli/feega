import type { RequestHandler } from './$types';
import { purgeHandler } from '$lib/server/telemetry/retention-handler';

export const GET: RequestHandler = ({ request }) => purgeHandler(request);
