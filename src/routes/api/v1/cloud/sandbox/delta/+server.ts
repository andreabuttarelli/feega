import type { RequestHandler } from './$types';
import { liveDelta } from '$lib/server/cloud-sandbox/tarball-live';

export const config = { maxDuration: 60 };

export const GET: RequestHandler = ({ request }) => liveDelta(request);
