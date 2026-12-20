import type { RequestHandler } from './$types';
import { reapHostsHandler } from '$lib/server/cloud/host-reaper';

export const GET: RequestHandler = ({ request }) => reapHostsHandler(request);
