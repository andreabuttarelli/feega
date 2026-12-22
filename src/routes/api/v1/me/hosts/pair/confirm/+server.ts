import type { RequestHandler } from './$types';
import { pairConfirm } from '$lib/server/cloud/host-pair-routes';

export const POST: RequestHandler = ({ request }) => pairConfirm(request);
