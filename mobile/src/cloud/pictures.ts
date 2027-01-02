import type { Api } from '../transport/relay';
import type { SendPicture } from '../transport/types';
import { call } from './open';

export const CLOUD_PICTURE_EDGE = 1568;
export const CLOUD_PICTURE_BYTES = 4 * 1024 * 1024;
export const TAKES_TEXT_ONLY = 'This chat takes text only.';
export const PICTURE_NOT_SENT = "That picture didn't go up. Check your connection and try again.";
export const PICTURE_NOT_READ = "That picture couldn't be opened.";
export const PICTURE_REFUSED = 'That picture cannot be sent. Use PNG, JPEG, WebP or GIF, up to 4 MB.';
export const NO_SERVER = 'Could not reach the server.';

const PICTURES_PATH = '/api/v1/cloud-pictures';
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_LARGE = 413;
const BASE64_CHUNK = 0x8000;

export enum PictureStatus {
  Ok = 'ok',
  NotOffered = 'not-offered',
  Failed = 'failed'
}

export enum PictureSupport {
  Yes = 'yes',
  TextOnly = 'text-only',
  Unknown = 'unknown'
}

export type UploadReply =
  | { status: PictureStatus.Ok; id: string; mimeType: string }
  | { status: PictureStatus.NotOffered }
  | { status: PictureStatus.Failed; message: string };

export type CloudReply = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  arrayBuffer: () => Promise<ArrayBuffer>;
  headers?: { get: (name: string) => string | null };
};

export type CloudFetch = (url: string, init: { method: string; headers: Record<string, string>; body?: Uint8Array }) => Promise<CloudReply>;

const defaultFetch: CloudFetch = async (url, init) => {
  const { fetch } = await import('expo/fetch');

  return fetch(url, init as never);
};

export const decodeBase64 = (data: string): Uint8Array => Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

export function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let at = 0; at < bytes.length; at += BASE64_CHUNK) {
    out += String.fromCharCode(...bytes.subarray(at, at + BASE64_CHUNK));
  }

  return btoa(out);
}

const jsonOf = async (reply: CloudReply): Promise<Record<string, unknown>> => {
  const body = await reply.json().catch(() => null);

  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
};

const lacksPictures = (status: number, body: Record<string, unknown>): boolean => status === HTTP_NOT_FOUND && (body.error === undefined || body.error === 'not_offered');

export async function uploadPicture(api: Pick<Api, 'base' | 'token'>, project: string, picture: SendPicture, send: CloudFetch = defaultFetch): Promise<UploadReply> {
  const bytes = decodeBase64(picture.data);
  if (bytes.length > CLOUD_PICTURE_BYTES) {
    return { status: PictureStatus.Failed, message: PICTURE_REFUSED };
  }

  try {
    const reply = await send(`${api.base}${PICTURES_PATH}?project=${encodeURIComponent(project)}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${api.token}`, 'content-type': picture.mimeType },
      body: bytes
    });
    const body = await jsonOf(reply);
    if (reply.status === HTTP_OK && typeof body.id === 'string' && typeof body.mimeType === 'string') {
      return { status: PictureStatus.Ok, id: body.id, mimeType: body.mimeType };
    }
    if (lacksPictures(reply.status, body)) {
      return { status: PictureStatus.NotOffered };
    }
    if (reply.status === HTTP_TOO_LARGE || body.error === 'invalid_picture' || body.error === 'too_large') {
      return { status: PictureStatus.Failed, message: PICTURE_REFUSED };
    }

    return { status: PictureStatus.Failed, message: PICTURE_NOT_SENT };
  } catch {
    return { status: PictureStatus.Failed, message: PICTURE_NOT_SENT };
  }
}

export async function downloadPictureBytes(api: Pick<Api, 'base' | 'token'>, id: string, send: CloudFetch = defaultFetch): Promise<{ mimeType: string; bytes: Uint8Array }> {
  const reply = await send(`${api.base}${PICTURES_PATH}/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { authorization: `Bearer ${api.token}` }
  });
  if (!reply.ok) {
    throw new Error(PICTURE_NOT_READ);
  }

  const mimeType = (reply.headers?.get('content-type') ?? 'image/jpeg').split(';')[0].trim();

  return { mimeType, bytes: new Uint8Array(await reply.arrayBuffer()) };
}

export async function downloadPicture(api: Pick<Api, 'base' | 'token'>, id: string, send: CloudFetch = defaultFetch): Promise<SendPicture> {
  const { mimeType, bytes } = await downloadPictureBytes(api, id, send);

  return { mimeType, data: encodeBase64(bytes) };
}

export async function loadPictures(api: Pick<Api, 'base' | 'token'>, ids: readonly string[], send: CloudFetch = defaultFetch): Promise<SendPicture[]> {
  const pictures: SendPicture[] = [];
  for (const id of ids) {
    pictures.push(await downloadPicture(api, id, send));
  }

  return pictures;
}

export async function loadPicturesFor(api: Pick<Api, 'base' | 'token'> | null | undefined, ids: readonly string[] | undefined, send: CloudFetch = defaultFetch): Promise<SendPicture[]> {
  if (!ids?.length) {
    return [];
  }
  if (!api) {
    throw new Error(NO_SERVER);
  }

  return loadPictures(api, ids, send);
}

export async function pictureSupport(api: Api, project: string): Promise<PictureSupport> {
  const reply = await call(api, 'GET', `${PICTURES_PATH}?project=${encodeURIComponent(project)}`);
  if (!reply) {
    return PictureSupport.Unknown;
  }
  if (reply.status === HTTP_OK && reply.body.pictures === true) {
    return PictureSupport.Yes;
  }
  if (lacksPictures(reply.status, reply.body)) {
    return PictureSupport.TextOnly;
  }

  return PictureSupport.Unknown;
}
