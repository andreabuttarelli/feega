import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { appsAccess } from '$lib/server/composio/apps-access-live';
import { appsPort } from '$lib/server/composio/instance';
import { ToolRefusal } from '$lib/server/mcp/ports';
import { machineRead, machineReader } from '$lib/server/proactive/live';

const BAD_REQUEST = 400;

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await appsAccess(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  const { tool, arguments: args = {} } = (await request.json().catch(() => ({}))) as { tool?: string; arguments?: Record<string, unknown> };
  if (!tool) {
    return json({ error: 'missing_tool' }, { status: BAD_REQUEST });
  }

  try {
    const reader = await machineReader(request);

    return json({ data: reader ? await machineRead(reader, tool, args) : await appsPort().run(access.orgId, tool, args) });
  } catch (error) {
    return error instanceof ToolRefusal ? json({ error: error.message }, { status: BAD_REQUEST }) : Promise.reject(error);
  }
};
