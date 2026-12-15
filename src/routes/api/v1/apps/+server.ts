import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction, can } from '$lib/org-roles';
import { teamAccessOf } from '$lib/server/figma/access';
import { Category } from '$lib/server/composio/categories';
import { toolkitsPort } from '$lib/server/composio/instance';
import { ToolkitsError } from '$lib/server/composio/toolkits-port';

const BAD_REQUEST = 400;
const BAD_GATEWAY = 502;

const CATEGORIES = new Set<string>(Object.values(Category));

const failed = (error: unknown) => (error instanceof ToolkitsError ? json({ error: 'apps_unavailable' }, { status: BAD_GATEWAY }) : Promise.reject(error));

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, null);
  if (access instanceof Response) {
    return access;
  }
  const asked = url.searchParams.get('category') ?? Category.All;
  const category = CATEGORIES.has(asked) ? (asked as Category) : Category.All;

  try {
    const toolkits = await toolkitsPort().list(access.orgId, { search: url.searchParams.get('search') ?? '', category });

    return json({ team: access.orgName, canManage: can(access.role, OrgAction.ManageApps), toolkits });
  } catch (error) {
    return failed(error);
  }
};

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  const { toolkit } = (await request.json().catch(() => ({}))) as { toolkit?: string };
  if (!toolkit) {
    return json({ error: 'missing_toolkit' }, { status: BAD_REQUEST });
  }

  try {
    return json(await toolkitsPort().startConnect(access.orgId, toolkit, access.userName, `${url.origin}/app`));
  } catch (error) {
    return failed(error);
  }
};

export const DELETE: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  const toolkit = url.searchParams.get('toolkit');
  if (!toolkit) {
    return json({ error: 'missing_toolkit' }, { status: BAD_REQUEST });
  }

  try {
    await toolkitsPort().disconnect(access.orgId, toolkit);

    return json({ connected: false });
  } catch (error) {
    return failed(error);
  }
};
