import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const CIPHER = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION_PREFIX = 'v1.';
const HKDF_INFO = 'cloud-chat';
const HKDF_DIGEST = 'sha256';

export type TurnAad = {
  projectId: string;
  chatId: string;
  mid: string;
  role: 'user' | 'assistant';
};

export type PictureAad = {
  projectId: string;
  authorId: string;
  pictureId: string;
};

function keyFor(secret: string, projectId: string): Buffer {
  const derived = hkdfSync(HKDF_DIGEST, Buffer.from(secret, 'utf8'), Buffer.from(projectId, 'utf8'), Buffer.from(HKDF_INFO, 'utf8'), KEY_BYTES);

  return Buffer.from(derived);
}

function aadFor(aad: TurnAad): Buffer {
  return Buffer.from(JSON.stringify([aad.chatId, aad.mid, aad.role]), 'utf8');
}

export function sealTurn(text: string, secret: string, aad: TurnAad): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, keyFor(secret, aad.projectId), iv);
  cipher.setAAD(aadFor(aad));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);

  return VERSION_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export function openTurn(sealed: string, secret: string, aad: TurnAad): string {
  return openBytes(sealed, secret, aad.projectId, aadFor(aad)).toString('utf8');
}

function aadForPicture(aad: PictureAad): Buffer {
  return Buffer.from(JSON.stringify([aad.projectId, aad.authorId, aad.pictureId]), 'utf8');
}

function sealBytes(bytes: Uint8Array, secret: string, projectId: string, aad: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, keyFor(secret, projectId), iv);
  cipher.setAAD(aad);
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);

  return VERSION_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function openBytes(sealed: string, secret: string, projectId: string, aad: Buffer): Buffer {
  if (!sealed.startsWith(VERSION_PREFIX)) {
    throw new Error('cloud_chat_bad_sealed');
  }

  const bytes = Buffer.from(sealed.slice(VERSION_PREFIX.length), 'base64url');
  if (bytes.length < IV_BYTES + TAG_BYTES) {
    throw new Error('cloud_chat_bad_sealed');
  }

  const iv = bytes.subarray(0, IV_BYTES);
  const tag = bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const body = bytes.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(CIPHER, keyFor(secret, projectId), iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(body), decipher.final()]);
}

export const sealPicture = (bytes: Uint8Array, secret: string, aad: PictureAad): string => sealBytes(bytes, secret, aad.projectId, aadForPicture(aad));

export const openPicture = (sealed: string, secret: string, aad: PictureAad): Buffer => openBytes(sealed, secret, aad.projectId, aadForPicture(aad));
