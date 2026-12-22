import type { RequestHandler } from './$types';
import { liveTarball } from '$lib/server/cloud-sandbox/tarball-live';

export const config = { maxDuration: 800 };

export const GET: RequestHandler = ({ request }) => liveTarball(request);
