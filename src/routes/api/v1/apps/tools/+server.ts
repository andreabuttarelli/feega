import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { appsAccess } from '$lib/server/composio/apps-access-live';
import { appsPort } from '$lib/server/composio/instance';
import { ToolRefusal } from '$lib/server/mcp/ports';
import { machineReader } from '$lib/server/proactive/live';

const BAD_GATEWAY = 502;

export const GET: RequestHandler = async ({ request, url }) => {
  const reader = await machineReader(request);
  const access = reader ?? (await appsAccess(request, url, OrgAction.ManageApps));
  if (access instanceof Response) {
    return access;
  }

  try {
    return json({ tools: await appsPort().search(access.orgId, url.searchParams.get('query') ?? '', reader?.apps) });
  } catch (error) {
    return error instanceof ToolRefusal ? json({ error: error.message }, { status: BAD_GATEWAY }) : Promise.reject(error);
  }
};
