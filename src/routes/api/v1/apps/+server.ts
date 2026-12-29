import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction, can } from '$lib/org-roles';
import { Who } from '$lib/server/composio/apps-access';
import { appsAccess } from '$lib/server/composio/apps-access-live';
import { Category } from '$lib/server/composio/categories';
import { toolkitsPort } from '$lib/server/composio/instance';
import { ToolkitsError, ToolkitsFailure } from '$lib/server/composio/toolkits-port';
import { recordConsent } from '$lib/server/proactive/live';

const BAD_REQUEST = 400;
const BAD_GATEWAY = 502;
const SERVICE_UNAVAILABLE = 503;

const CATEGORIES = new Set<string>(Object.values(Category));

const ANSWERS: Record<ToolkitsFailure, { status: number; error: string }> = {
  [ToolkitsFailure.NotConfigured]: { status: SERVICE_UNAVAILABLE, error: 'apps_not_configured' },
  [ToolkitsFailure.Unavailable]: { status: BAD_GATEWAY, error: 'apps_unavailable' }
};

const failed = (error: unknown) => {
  if (!(error instanceof ToolkitsError)) {
    return Promise.reject(error);
  }
  const { status, error: code } = ANSWERS[error.kind];

  return json({ error: code }, { status });
};

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await appsAccess(request, url, null);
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
  const access = await appsAccess(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  const { toolkit } = (await request.json().catch(() => ({}))) as { toolkit?: string };
  if (!toolkit) {
    return json({ error: 'missing_toolkit' }, { status: BAD_REQUEST });
  }

  try {
    const started = await toolkitsPort().startConnect(access.orgId, toolkit, access.userId, `${url.origin}/app`);
    await recordConsent(access.orgId, toolkit, access.userId);

    return json(started);
  } catch (error) {
    return failed(error);
  }
};

export const DELETE: RequestHandler = async ({ request, url }) => {
  const access = await appsAccess(request, url, OrgAction.ManageApps, Who.Person);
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
