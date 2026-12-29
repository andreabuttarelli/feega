import type { RequestHandler } from './$types';
import { cappedDeps } from '$lib/server/proactive/live';
import { billedCaller } from '$lib/server/cloud-sandbox/machine-auth-db';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';

export const POST: RequestHandler = async ({ request, url }) => {
  if (!offered()) {
    return notOffered();
  }

  const caller = await billedCaller(request);
  if (caller instanceof Response) {
    return caller;
  }

  return forwardMessages(request, caller.orgId, await cappedDeps(request, proxyDeps(request, url, caller.userId)));
};
