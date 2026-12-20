import type { RequestHandler } from './$types';
import { pairStart } from '$lib/server/cloud/host-pair-routes';

export const POST: RequestHandler = ({ request }) => pairStart(request);
