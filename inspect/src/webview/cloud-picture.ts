import type { Picture } from '../host/ai/agent-session';

export const OPENING_PICTURE_PATH = '/__feega/picture';
export const PICTURE_EDGE = 1568;
export const PICTURE_REQUEST_BYTES = 4 * 1024 * 1024;
export const PICTURE_TEXT_ONLY = 'This chat takes text only.';
export const PICTURE_UPLOAD_FAILED = "That picture didn't go up. Try again.";
export const PICTURE_REFUSED = 'That picture cannot be sent. Use PNG, JPEG, WebP or GIF, up to 4 MB.';

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_LARGE = 413;
const QUALITIES = [0.85, 0.7, 0.55, 0.4, 0.3];
const BASE64_CHUNK = 0x8000;

export type OpeningUpload = { ok: true; id: string; mimeType: string } | { ok: false; message: string; textOnly?: true };

const base64Of = (bytes: Uint8Array): string => {
  let out = '';
  for (let at = 0; at < bytes.length; at += BASE64_CHUNK) {
    out += String.fromCharCode(...bytes.subarray(at, at + BASE64_CHUNK));
  }

  return btoa(out);
};

export const decodePicture = (data: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

export const fitEdge = (width: number, height: number, edge: number = PICTURE_EDGE): { width: number; height: number } | null => {
  if (Math.max(width, height) <= edge) {
    return null;
  }

  return width >= height ? { width: edge, height: Math.max(1, Math.round((height * edge) / width)) } : { width: Math.max(1, Math.round((width * edge) / height)), height: edge };
};

const canvasBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

export async function shrinkPicture(picture: Picture): Promise<Picture> {
  const bytes = decodePicture(picture.data);
  const needsReencode = bytes.length > PICTURE_REQUEST_BYTES;
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    if (needsReencode) {
      throw new Error(PICTURE_REFUSED);
    }

    return picture;
  }

  const bitmap = await createImageBitmap(new Blob([bytes], { type: picture.mimeType })).catch(() => null);
  if (!bitmap) {
    if (needsReencode) {
      throw new Error(PICTURE_REFUSED);
    }

    return picture;
  }

  const fitted = fitEdge(bitmap.width, bitmap.height);
  if (!fitted && !needsReencode) {
    bitmap.close();

    return picture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = fitted?.width ?? bitmap.width;
  canvas.height = fitted?.height ?? bitmap.height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();

    return picture;
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of QUALITIES) {
    const blob = await canvasBlob(canvas, quality);
    if (blob && blob.size <= PICTURE_REQUEST_BYTES) {
      return { mimeType: 'image/jpeg', data: base64Of(new Uint8Array(await blob.arrayBuffer())) };
    }
  }

  throw new Error(PICTURE_REFUSED);
}

export async function uploadOpeningPicture(picture: Picture, send: typeof fetch = fetch): Promise<OpeningUpload> {
  const bytes = decodePicture(picture.data);
  try {
    const response = await send(OPENING_PICTURE_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': picture.mimeType },
      body: bytes as unknown as BodyInit
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.status === HTTP_OK && typeof body?.id === 'string') {
      return { ok: true, id: body.id, mimeType: typeof body.mimeType === 'string' ? body.mimeType : picture.mimeType };
    }
    if (response.status === HTTP_NOT_FOUND && body?.error === 'not_offered') {
      return { ok: false, textOnly: true, message: PICTURE_TEXT_ONLY };
    }
    if (response.status === HTTP_TOO_LARGE || body?.error === 'invalid_picture' || body?.error === 'too_large') {
      return { ok: false, message: PICTURE_REFUSED };
    }

    return { ok: false, message: PICTURE_UPLOAD_FAILED };
  } catch {
    return { ok: false, message: PICTURE_UPLOAD_FAILED };
  }
}
