import { openOrg } from '$lib/server/cli-auth';
import { deviceStore } from '$lib/server/push/devices';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;

  return deviceStore(() => call.supabase, Date.now).register({ userId: call.user.id, orgId: call.orgId }, await request.json().catch(() => null));
};
