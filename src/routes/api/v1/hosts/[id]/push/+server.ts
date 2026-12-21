import { PROOF_HEADER } from '../../../../../../../packages/share-protocol/src/host-proof';
import { bodyOf } from '$lib/server/cloud/access';
import { pushToOwner } from '$lib/server/push/push-owner';
import { livePush } from '$lib/server/push/runtime';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, params }) => pushToOwner(livePush(), params.id, request.headers.get(PROOF_HEADER) ?? '', await bodyOf(request));
