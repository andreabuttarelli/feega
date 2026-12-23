import type { SupabaseClient } from '@supabase/supabase-js';

export const MAX_BYTES = 153600;

const BUCKET = 'project-pictures';
const LINK_SECONDS = 600;

export enum PictureRefusal {
  TooBig = 'too_big',
  BadType = 'bad_type',
  BadKind = 'bad_kind',
  Off = 'off',
  NotReady = 'not_ready',
  NotFound = 'not_found'
}

const EXTENSION_OF: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

const KINDS = ['page', 'board'];

export type Picture = { bytes: Uint8Array; mime: string; kind: string; hash: string };

export type PictureRow = { id: string; orgId: string; kind: string | null; at: string | null; off: boolean };

export type PictureLink = { url: string; kind: string };

export async function parsePicture(request: Request): Promise<Picture | PictureRefusal> {
  const mime = request.headers.get('content-type')?.split(';')[0] ?? '';
  if (!EXTENSION_OF[mime]) {
    return PictureRefusal.BadType;
  }

  const kind = request.headers.get('x-picture-kind') ?? '';
  if (!KINDS.includes(kind)) {
    return PictureRefusal.BadKind;
  }

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) {
    return PictureRefusal.TooBig;
  }

  return { bytes, mime, kind, hash: (request.headers.get('x-picture-hash') ?? '').slice(0, 64) };
}

const pathOf = (orgId: string, projectId: string, mime: string) => `${orgId}/${projectId}.${EXTENSION_OF[mime]}`;

export async function savePicture(db: SupabaseClient, orgId: string, projectId: string, picture: Picture): Promise<PictureRefusal | null> {
  const found = await db.from('team_projects').select('picture_off').eq('id', projectId).eq('org_id', orgId).maybeSingle();
  if (!found.data) {
    return PictureRefusal.NotFound;
  }
  if ((found.data as { picture_off: boolean }).picture_off) {
    return PictureRefusal.Off;
  }

  const uploaded = await db.storage.from(BUCKET).upload(pathOf(orgId, projectId, picture.mime), picture.bytes, { contentType: picture.mime, upsert: true, cacheControl: String(LINK_SECONDS) });
  if (uploaded.error) {
    return PictureRefusal.NotReady;
  }

  const marked = await db.from('team_projects').update({ picture_kind: picture.kind, picture_at: new Date().toISOString(), picture_hash: picture.hash }).eq('id', projectId).eq('org_id', orgId);

  return marked.error ? PictureRefusal.NotReady : null;
}

export async function setPictureOff(db: SupabaseClient, orgId: string, projectId: string, off: boolean): Promise<void> {
  await db.from('team_projects').update({ picture_off: off }).eq('id', projectId).eq('org_id', orgId);
}

export async function pictureUrls(db: SupabaseClient, rows: PictureRow[]): Promise<Map<string, PictureLink>> {
  const shown = rows.filter((row) => row.kind && row.at && !row.off);
  const links = new Map<string, PictureLink>();
  if (!shown.length) {
    return links;
  }

  const paths = shown.flatMap((row) => Object.keys(EXTENSION_OF).map((mime) => pathOf(row.orgId, row.id, mime)));
  const signed = await db.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
  if (signed.error || !signed.data) {
    return links;
  }

  for (const row of shown) {
    const hit = signed.data.find((one) => one.signedUrl && !one.error && one.path?.startsWith(`${row.orgId}/${row.id}.`));
    if (hit?.signedUrl) {
      links.set(row.id, { url: hit.signedUrl, kind: row.kind as string });
    }
  }

  return links;
}
