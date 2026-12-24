import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { teamAccessOf } from '$lib/server/figma/access';
import { figmaFailure } from '$lib/server/figma/failure';
import { framePictures } from '$lib/server/figma/figma-designs';
import { fileKeyOf } from '$lib/server/figma/figma-tokens';
import { figmaPort } from '$lib/server/figma/instance';

const BAD_REQUEST = 400;
const MOST_FRAMES = 24;
const NODE_ID = /^[0-9:;-]{1,40}$/;

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, null);
  if (access instanceof Response) {
    return access;
  }
  const fileKey = fileKeyOf(url.searchParams.get('file') ?? '');
  const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
  if (!fileKey || ids.length === 0 || ids.length > MOST_FRAMES || !ids.every((id) => NODE_ID.test(id))) {
    return json({ error: 'bad_request' }, { status: BAD_REQUEST });
  }

  try {
    return json({ pictures: await framePictures(figmaPort(), access.orgId, fileKey, ids) });
  } catch (error) {
    return figmaFailure(error);
  }
};
