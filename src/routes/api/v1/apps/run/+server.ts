import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { appsAccess } from '$lib/server/composio/apps-access-live';
import { appsPort } from '$lib/server/composio/instance';
import { PolicyRefusal, ToolRefusal } from '$lib/server/mcp/ports';
import { machineRead, machineReader } from '$lib/server/proactive/live';

const BAD_REQUEST = 400;
const BUSY = 'I am finishing something for the project, try again in a few minutes.';

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await appsAccess(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  const { tool, arguments: args = {} } = (await request.json().catch(() => ({}))) as { tool?: string; arguments?: Record<string, unknown> };
  if (!tool) {
    return json({ error: 'missing_tool' }, { status: BAD_REQUEST });
  }

  const reader = await machineReader(request);

  try {

    return json({ data: reader ? await machineRead(reader, tool, args) : await appsPort().run(access.orgId, tool, args) });
  } catch (error) {
    if (!(error instanceof ToolRefusal)) {
      return Promise.reject(error);
    }

    return json({ error: reader && error instanceof PolicyRefusal ? BUSY : error.message }, { status: BAD_REQUEST });
  }
};
