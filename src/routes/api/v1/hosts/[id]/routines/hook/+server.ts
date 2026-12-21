import { env } from '$env/dynamic/private';
import { PROOF_HEADER } from '../../../../../../../../packages/share-protocol/src/host-proof';
import { bodyOf } from '$lib/server/cloud/access';
import { hookDb } from '$lib/server/routines/hook-db';
import { registerHook } from '$lib/server/routines/host-routines';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, params, url }) => registerHook({ db: hookDb(), key: env.ROUTINE_HOOK_KEY, origin: url.origin, now: Date.now }, params.id, request.headers.get(PROOF_HEADER) ?? '', await bodyOf(request));
