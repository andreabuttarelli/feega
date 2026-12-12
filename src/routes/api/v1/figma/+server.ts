import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction, can } from '$lib/org-roles';
import { teamAccessOf } from '$lib/server/figma/access';
import { figmaPort } from '$lib/server/figma/instance';
import { FigmaPortError } from '$lib/server/figma/port';

const BAD_GATEWAY = 502;

const failed = (error: unknown) => (error instanceof FigmaPortError ? json({ error: 'figma_unavailable' }, { status: BAD_GATEWAY }) : Promise.reject(error));

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, null);
  if (access instanceof Response) {
    return access;
  }

  try {
    const connection = await figmaPort().connection(access.orgId);

    return json({ team: access.orgName, connected: connection !== null, connectedBy: connection?.connectedBy ?? null, canManage: can(access.role, OrgAction.ManageFigma) });
  } catch (error) {
    return failed(error);
  }
};

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.ManageFigma);
  if (access instanceof Response) {
    return access;
  }

  try {
    return json(await figmaPort().startConnect(access.orgId, access.userName));
  } catch (error) {
    return failed(error);
  }
};

export const DELETE: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.ManageFigma);
  if (access instanceof Response) {
    return access;
  }

  try {
    await figmaPort().disconnect(access.orgId);

    return json({ connected: false });
  } catch (error) {
    return failed(error);
  }
};
