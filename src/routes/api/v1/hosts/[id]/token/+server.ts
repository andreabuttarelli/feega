import type { RequestHandler } from './$types';
import { hostTokenHandler } from '$lib/server/cloud/host-link-db';

export const POST: RequestHandler = ({ request, params }) => hostTokenHandler(request, params.id);
