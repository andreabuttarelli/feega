import { PROOF_HEADER } from '../../../../../../../packages/share-protocol/src/host-proof';
import { bodyOf } from '$lib/server/cloud/access';
import { pushToOwner } from '$lib/server/push/push-owner';
import { livePush, provenOwner } from '$lib/server/push/runtime';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, params }) => {
  const owner = await provenOwner(params.id, request.headers.get(PROOF_HEADER) ?? '');
  if (owner instanceof Response) {
    return owner;
  }

  return pushToOwner(livePush(), owner, await bodyOf(request));
};
