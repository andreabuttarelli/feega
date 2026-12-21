import { PROOF_HEADER } from '../../../../../../../../packages/share-protocol/src/host-proof';
import { hookDb } from '$lib/server/routines/hook-db';
import { claimEvents } from '$lib/server/routines/host-routines';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ request, params }) => claimEvents({ db: hookDb(), now: Date.now }, params.id, request.headers.get(PROOF_HEADER) ?? '');
