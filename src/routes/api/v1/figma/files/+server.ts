import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { teamAccessOf } from '$lib/server/figma/access';
import { figmaFailure } from '$lib/server/figma/failure';
import { projectFiles } from '$lib/server/figma/figma-designs';
import { figmaPort } from '$lib/server/figma/instance';

const BAD_REQUEST = 400;
const PROJECT_ID = /^\d{1,20}$/;

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, null);
  if (access instanceof Response) {
    return access;
  }
  const project = url.searchParams.get('project') ?? '';
  if (!PROJECT_ID.test(project)) {
    return json({ error: 'bad_project' }, { status: BAD_REQUEST });
  }

  try {
    return json({ files: await projectFiles(figmaPort(), access.orgId, project) });
  } catch (error) {
    return figmaFailure(error);
  }
};
