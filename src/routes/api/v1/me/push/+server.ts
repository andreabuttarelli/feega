import { bodyOf } from '$lib/server/cloud/access';
import { openOrg } from '$lib/server/cli-auth';
import { pushToOwner } from '$lib/server/push/push-owner';
import { livePush } from '$lib/server/push/runtime';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;

  return pushToOwner(livePush(), { userId: call.user.id, orgId: call.orgId }, await bodyOf(request));
};
