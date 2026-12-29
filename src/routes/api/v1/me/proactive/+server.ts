import type { RequestHandler } from './$types';
import { machinePorts } from '$lib/server/proactive/live';
import { proactiveHandler } from '$lib/server/proactive/machine-api';

export const config = { maxDuration: 60 };

export const POST: RequestHandler = ({ request }) => proactiveHandler(request, machinePorts());
