import { json } from '@sveltejs/kit';
import { openOrg } from '$lib/server/cli-auth';
import { Endpoint, refuseUnless } from '$lib/server/org-access';
import { bodyOf, Http, reject } from '$lib/server/cloud/access';
import { isProjectId } from '$lib/server/projects/validate';
import { parsePicture, PictureRefusal, savePicture, setPictureOff } from './picture';

const STATUS_OF: Record<PictureRefusal, Http> = {
  [PictureRefusal.TooBig]: Http.BadRequest,
  [PictureRefusal.BadType]: Http.BadRequest,
  [PictureRefusal.BadKind]: Http.BadRequest,
  [PictureRefusal.Off]: Http.NoContent,
  [PictureRefusal.NotReady]: Http.NoContent,
  [PictureRefusal.NotFound]: Http.NotFound
};

async function opened(request: Request, projectId: string) {
  const call = await openOrg(request);
  if (call.error) {
    return { error: call.error };
  }

  const refusal = await refuseUnless(call.call, Endpoint.ProjectPicture);
  if (refusal) {
    return { error: refusal };
  }

  return isProjectId(projectId) ? { call: call.call } : { error: reject('project_not_found', Http.NotFound) };
}

export async function uploadPicture(request: Request, projectId: string): Promise<Response> {
  const ready = await opened(request, projectId);
  if (ready.error) {
    return ready.error;
  }

  const picture = await parsePicture(request);
  if (typeof picture === 'string') {
    return new Response(null, { status: STATUS_OF[picture] });
  }

  const { supabase, orgId } = ready.call;
  const refusal = await savePicture(supabase, orgId, projectId, picture);

  return refusal ? new Response(null, { status: STATUS_OF[refusal] }) : json({ ok: true }, { status: Http.Ok });
}

export async function switchPicture(request: Request, projectId: string): Promise<Response> {
  const ready = await opened(request, projectId);
  if (ready.error) {
    return ready.error;
  }

  const body = (await bodyOf(request)) as { off?: unknown } | null;
  if (typeof body?.off !== 'boolean') {
    return reject('invalid_switch', Http.BadRequest);
  }

  await setPictureOff(ready.call.supabase, ready.call.orgId, projectId, body.off);

  return json({ ok: true }, { status: Http.Ok });
}
