export const CREDENTIAL_PREFIX = 'fmc_';

export const CREDENTIAL_TTL_MS = 20 * 60 * 1000;

export type CredentialClaims = { sbx: string; org: string; sub: string; prj?: string };

export type VerifiedCredential = CredentialClaims & { exp: number };

const DOMAIN = 'feega-machine-credential:';
const SEPARATOR = '.';
const encoder = new TextEncoder();

const toBase64Url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) {
    return null;
  }

  try {
    return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

const keyOf = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(`${DOMAIN}${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

async function signature(payload: string, secret: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', await keyOf(secret), encoder.encode(payload))));
}

export async function mintCredential(claims: CredentialClaims, secret: string, nowMs: number): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ ...claims, exp: nowMs + CREDENTIAL_TTL_MS })));

  return `${CREDENTIAL_PREFIX}${payload}${SEPARATOR}${await signature(payload, secret)}`;
}

const isClaims = (value: unknown): value is VerifiedCredential => {
  const claims = value as Partial<VerifiedCredential> | null;

  return typeof claims?.sbx === 'string' && typeof claims.org === 'string' && typeof claims.sub === 'string' && typeof claims.exp === 'number' && (claims.prj === undefined || typeof claims.prj === 'string');
};

export async function verifyCredential(token: string, secret: string, nowMs: number): Promise<VerifiedCredential | null> {
  if (!token.startsWith(CREDENTIAL_PREFIX)) {
    return null;
  }

  const [payload, given, extra] = token.slice(CREDENTIAL_PREFIX.length).split(SEPARATOR);
  if (!payload || !given || extra !== undefined || given !== (await signature(payload, secret))) {
    return null;
  }

  const bytes = fromBase64Url(payload);
  try {
    const claims = bytes && JSON.parse(new TextDecoder().decode(bytes));

    return isClaims(claims) && claims.exp > nowMs ? claims : null;
  } catch {
    return null;
  }
}
