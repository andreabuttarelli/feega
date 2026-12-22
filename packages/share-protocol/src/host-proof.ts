export enum HostAction {
  Token = 'token',
  Revoke = 'revoke',
  Routines = 'routines',
  Notify = 'notify',
  Push = 'push',
  Owner = 'owner'
}

export const PROOF_HEADER = 'x-feega-host-proof';

const PROOF_WINDOW_MS = 60_000;
const PUBLIC_KEY_BYTES = 32;
const ALGORITHM = 'Ed25519';
const SEPARATOR = '.';
const encoder = new TextEncoder();

export type HostKeyPair = { publicKey: string; privateKey: string };

const CHARS_PER_CHUNK = 0x8000;

export function b64url(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += CHARS_PER_CHUNK) {
    text += String.fromCharCode(...bytes.subarray(start, start + CHARS_PER_CHUNK));
  }

  return btoa(text).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function fromB64url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');

    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const messageOf = (hostId: string, action: HostAction, stamp: string) => encoder.encode(`${hostId}\n${action}\n${stamp}`);

export function isHostPublicKey(value: unknown): value is string {
  return typeof value === 'string' && fromB64url(value)?.length === PUBLIC_KEY_BYTES;
}

export async function hostKeyPair(): Promise<HostKeyPair> {
  const pair = (await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify'])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const privateKey = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));

  return { publicKey: b64url(publicKey), privateKey: b64url(privateKey) };
}

export async function proofHeader(privateKey: string, hostId: string, action: HostAction, nowMs: number): Promise<string> {
  const bytes = fromB64url(privateKey);
  if (!bytes) {
    throw new Error('host key is not readable');
  }

  const key = await crypto.subtle.importKey('pkcs8', bytes, ALGORITHM, false, ['sign']);
  const stamp = String(nowMs);
  const signature = new Uint8Array(await crypto.subtle.sign(ALGORITHM, key, messageOf(hostId, action, stamp)));

  return `${stamp}${SEPARATOR}${b64url(signature)}`;
}

export async function verifyProof(publicKey: string, header: string, hostId: string, action: HostAction, nowMs: number): Promise<boolean> {
  const [stamp, signature, ...rest] = header.split(SEPARATOR);
  const raw = fromB64url(publicKey);
  const sig = signature ? fromB64url(signature) : null;
  if (rest.length || !stamp || !sig || raw?.length !== PUBLIC_KEY_BYTES) {
    return false;
  }
  if (!Number.isFinite(Number(stamp)) || Math.abs(nowMs - Number(stamp)) > PROOF_WINDOW_MS) {
    return false;
  }

  try {
    const key = await crypto.subtle.importKey('raw', raw, ALGORITHM, false, ['verify']);

    return await crypto.subtle.verify(ALGORITHM, key, sig, messageOf(hostId, action, stamp));
  } catch {
    return false;
  }
}

export async function signText(privateKey: string, text: string): Promise<string> {
  const bytes = fromB64url(privateKey);
  if (!bytes) {
    throw new Error('host key is not readable');
  }

  const key = await crypto.subtle.importKey('pkcs8', bytes, ALGORITHM, false, ['sign']);

  return b64url(new Uint8Array(await crypto.subtle.sign(ALGORITHM, key, encoder.encode(text))));
}

export async function verifyText(publicKey: string, signature: string, text: string): Promise<boolean> {
  const raw = fromB64url(publicKey);
  const sig = fromB64url(signature);
  if (raw?.length !== PUBLIC_KEY_BYTES || !sig) {
    return false;
  }

  try {
    const key = await crypto.subtle.importKey('raw', raw, ALGORITHM, false, ['verify']);

    return await crypto.subtle.verify(ALGORITHM, key, sig, encoder.encode(text));
  } catch {
    return false;
  }
}
