import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { teamAccessOf } from '$lib/server/figma/access';
import { fileKeyOf } from '$lib/server/figma/figma-tokens';
import { importTokens } from '$lib/server/figma/figma-import';
import { figmaPort } from '$lib/server/figma/instance';
import { FigmaPortError } from '$lib/server/figma/port';

const BAD_REQUEST = 400;
const BAD_GATEWAY = 502;
const NOT_CONNECTED = 409;
const RATE_LIMITED = 429;

const ANSWER_OF_STATUS: Record<number, { error: string; status: number }> = {
  [NOT_CONNECTED]: { error: 'not_connected', status: NOT_CONNECTED },
  [RATE_LIMITED]: { error: 'figma_rate_limited', status: RATE_LIMITED }
};

export const POST: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.Edit);
  if (access instanceof Response) {
    return access;
  }

  const body = (await request.json().catch(() => ({}))) as { file?: unknown };
  const fileKey = typeof body.file === 'string' ? fileKeyOf(body.file) : null;
  if (!fileKey) {
    return json({ error: 'bad_file_link' }, { status: BAD_REQUEST });
  }

  try {
    return json(await importTokens(figmaPort(), access.orgId, fileKey));
  } catch (error) {
    if (!(error instanceof FigmaPortError)) {
      throw error;
    }
    const answer = ANSWER_OF_STATUS[error.status];
    if (answer) {
      return json({ error: answer.error }, { status: answer.status });
    }

    return json({ error: 'figma_unavailable', detail: error.status }, { status: error.status === BAD_REQUEST ? BAD_REQUEST : BAD_GATEWAY });
  }
};
