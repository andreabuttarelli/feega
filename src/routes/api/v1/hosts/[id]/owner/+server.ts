import type { RequestHandler } from './$types';
import { hostOwnerHandler } from '$lib/server/cloud/host-link-db';

export const POST: RequestHandler = ({ request, params }) => hostOwnerHandler(request, params.id);
