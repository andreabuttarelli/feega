import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';

export const POST: RequestHandler = async ({ request, url }) => {
  if (!offered()) {
    return notOffered();
  }

  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  return forwardMessages(request, call.orgId, proxyDeps(url, call.user?.id ?? null));
};
