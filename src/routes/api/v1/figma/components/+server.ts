import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { teamAccessOf } from '$lib/server/figma/access';
import { figmaFailure } from '$lib/server/figma/failure';
import { fileKeyOf } from '$lib/server/figma/figma-tokens';
import { importComponents } from '$lib/server/figma/figma-components';
import { figmaPort } from '$lib/server/figma/instance';

const BAD_REQUEST = 400;

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.Edit);
  if (access instanceof Response) {
    return access;
  }

  const body = (await request.json().catch(() => ({}))) as { file?: unknown; ids?: unknown };
  const fileKey = typeof body.file === 'string' ? fileKeyOf(body.file) : null;
  if (!fileKey) {
    return json({ error: 'bad_file_link' }, { status: BAD_REQUEST });
  }

  try {
    return json(await importComponents(figmaPort(), access.orgId, fileKey, Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string') : undefined));
  } catch (error) {
    return figmaFailure(error);
  }
};
