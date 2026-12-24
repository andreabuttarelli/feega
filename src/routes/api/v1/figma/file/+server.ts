import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { teamAccessOf } from '$lib/server/figma/access';
import { figmaFailure } from '$lib/server/figma/failure';
import { fileDetail } from '$lib/server/figma/figma-designs';
import { fileKeyOf } from '$lib/server/figma/figma-tokens';
import { figmaPort } from '$lib/server/figma/instance';

const BAD_REQUEST = 400;

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, null);
  if (access instanceof Response) {
    return access;
  }
  const fileKey = fileKeyOf(url.searchParams.get('file') ?? '');
  if (!fileKey) {
    return json({ error: 'bad_file_link' }, { status: BAD_REQUEST });
  }

  try {
    return json(await fileDetail(figmaPort(), access.orgId, fileKey));
  } catch (error) {
    return figmaFailure(error);
  }
};
