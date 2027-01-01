import { json } from '@sveltejs/kit';
import { readBodyLimited } from '../../../../packages/limited-body/src';
import { OrgAction } from '$lib/org-roles';
import { MAX_REQUEST_BYTES, PictureFault, readPicture } from './picture';
import { loadPictureRow } from './picture-read';
import type { ChatDeps } from './ports';
import { sealPicture } from './seal';
import { isUuid } from './validate';

const BEARER = /^Bearer\s+/i;
const NO_STORE = { 'cache-control': 'private, no-store' };

enum Status {
  Ok = 200,
  BadRequest = 400,
  NotFound = 404,
  TooLarge = 413,
  ServerError = 500
}

const answer = (body: Record<string, unknown>, status = Status.Ok) => json(body, { status, headers: NO_STORE });
const notOffered = () => answer({ error: 'not_offered' }, Status.NotFound);
const notFound = () => answer({ error: 'not_found' }, Status.NotFound);
const tooLarge = () => answer({ error: 'too_large' }, Status.TooLarge);

function tokenOf(request: Request): string {
  const header = request.headers.get('authorization') ?? '';

  return BEARER.test(header) ? header.replace(BEARER, '') : '';
}

const withinLimit = (request: Request): Promise<Uint8Array | null> => readBodyLimited(request, MAX_REQUEST_BYTES);

export async function listPictures(deps: ChatDeps, request: Request, url: URL): Promise<Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const who = await deps.gate.identify(request);
  if (who instanceof Response) {
    return who;
  }

  const projectId = url.searchParams.get('project') ?? '';
  if (!isUuid(projectId)) {
    return notFound();
  }

  const access = await deps.gate.open(tokenOf(request), projectId, OrgAction.Edit);
  if (access instanceof Response) {
    return notFound();
  }

  const rows = await deps.pictures().listOwned(access.project.id, who);

  return answer({ pictures: true, ids: rows.map((row) => row.id) });
}

export async function uploadPicture(deps: ChatDeps, request: Request, url: URL): Promise<Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const who = await deps.gate.identify(request);
  if (who instanceof Response) {
    return who;
  }

  const projectId = url.searchParams.get('project') ?? '';
  if (!isUuid(projectId)) {
    return notFound();
  }

  const access = await deps.gate.open(tokenOf(request), projectId, OrgAction.Edit);
  if (access instanceof Response) {
    return access.status === Status.NotFound ? notFound() : access;
  }

  const bytes = await withinLimit(request);
  if (bytes === null) {
    return tooLarge();
  }

  const read = readPicture(bytes);
  if (!read.ok) {
    return read.fault === PictureFault.TooLarge ? tooLarge() : answer({ error: 'invalid_picture' }, Status.BadRequest);
  }

  const id = crypto.randomUUID();
  const sealed = sealPicture(bytes, secret, { projectId: access.project.id, authorId: who, pictureId: id });
  await deps.pictures().insert({ id, orgId: access.project.orgId, projectId: access.project.id, authorId: who, mimeType: read.mime, sealed, nowIso: deps.now() });

  return answer({ id, mimeType: read.mime });
}

export async function getPicture(deps: ChatDeps, request: Request, id: string): Promise<Response> {
  const secret = deps.key();
  if (!secret) {
    return notOffered();
  }

  const who = await deps.gate.identify(request);
  if (who instanceof Response) {
    return who;
  }

  if (!isUuid(id)) {
    return notFound();
  }

  const row = await deps.pictures().find(id);
  if (!row || row.authorId !== who) {
    return notFound();
  }

  const access = await deps.gate.open(tokenOf(request), row.projectId, OrgAction.View);
  if (access instanceof Response) {
    return notFound();
  }

  try {
    const loaded = loadPictureRow(row, secret);
    const bytes = new Uint8Array(Buffer.from(loaded.data, 'base64'));

    return new Response(bytes, { status: Status.Ok, headers: { 'content-type': row.mimeType, ...NO_STORE } });
  } catch {
    return answer({ error: 'unreadable' }, Status.ServerError);
  }
}
