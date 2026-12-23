import type { RequestHandler } from './$types';
import { billedCaller } from '$lib/server/cloud-sandbox/machine-auth-db';
import { forwardCountTokens } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';

export const POST: RequestHandler = async ({ request, url }) => {
  if (!offered()) {
    return notOffered();
  }

  const caller = await billedCaller(request);
  if (caller instanceof Response) {
    return caller;
  }

  return forwardCountTokens(request, proxyDeps(request, url, caller.userId));
};
