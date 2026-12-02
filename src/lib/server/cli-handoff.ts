export type HandoffSession = { access_token: string; refresh_token: string; expires_at: number };

export enum HandoffCheck {
  Valid = 'valid',
  Malformed = 'malformed',
  Expired = 'expired',
  WrongVerifier = 'wrong_verifier'
}

export type HandoffVerdict = { check: HandoffCheck.Valid; session: HandoffSession; state: string } | { check: Exclude<HandoffCheck, HandoffCheck.Valid> };

type Sealed = { session: HandoffSession; state: string; exp: number };

export const HANDOFF_TTL_SECONDS = 120;

const STATE_SEPARATOR = '.';
const STATE_PARTS_WITH_CHALLENGE = 3;
const KEY_LABEL = 'feega-cli-handoff-v1';
const IV_BYTES = 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

const fromBase64Url = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, 'base64url'));

export function challengeOfState(state: string): string | null {
  const parts = state.split(STATE_SEPARATOR);

  return parts.length === STATE_PARTS_WITH_CHALLENGE && parts[2] ? parts[2] : null;
}

async function keyOf(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);

  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: encoder.encode(KEY_LABEL) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function challengeOfVerifier(verifier: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))));
}

export async function sealHandoff({ session, state, secret, now, ttlSeconds = HANDOFF_TTL_SECONDS }: { session: HandoffSession; state: string; secret: string; now: number; ttlSeconds?: number }): Promise<string> {
  if (!challengeOfState(state)) {
    throw new Error('state without a challenge');
  }

  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed: Sealed = { session, state, exp: now + ttlSeconds };
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(secret), encoder.encode(JSON.stringify(sealed)));

  return toBase64Url(new Uint8Array([...iv, ...new Uint8Array(cipher)]));
}

async function unsealed(code: string, secret: string): Promise<Sealed | null> {
  const bytes = fromBase64Url(code);

  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, IV_BYTES) }, await keyOf(secret), bytes.slice(IV_BYTES));

    return JSON.parse(decoder.decode(plain)) as Sealed;
  } catch {
    return null;
  }
}

export async function openHandoff({ code, verifier, secret, now }: { code: string; verifier: string; secret: string; now: number }): Promise<HandoffVerdict> {
  const sealed = await unsealed(code, secret);
  if (!sealed) {
    return { check: HandoffCheck.Malformed };
  }

  if (sealed.exp < now) {
    return { check: HandoffCheck.Expired };
  }

  if ((await challengeOfVerifier(verifier)) !== challengeOfState(sealed.state)) {
    return { check: HandoffCheck.WrongVerifier };
  }

  return { check: HandoffCheck.Valid, session: sealed.session, state: sealed.state };
}
