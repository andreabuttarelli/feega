export type Scheme = { prefix: string; domain: string; ttlMs: number };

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

const keyOf = ({ domain }: Scheme, secret: string) => crypto.subtle.importKey('raw', encoder.encode(`${domain}${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

async function signature(scheme: Scheme, payload: string, secret: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', await keyOf(scheme, secret), encoder.encode(payload))));
}

export async function signCode<T extends object>(scheme: Scheme, claims: T, secret: string, nowMs: number): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ ...claims, exp: nowMs + scheme.ttlMs })));

  return `${scheme.prefix}${payload}${SEPARATOR}${await signature(scheme, payload, secret)}`;
}

export async function readCode(scheme: Scheme, token: string, secret: string, nowMs: number): Promise<(Record<string, unknown> & { exp: number }) | null> {
  if (!token.startsWith(scheme.prefix)) {
    return null;
  }

  const [payload, given, extra] = token.slice(scheme.prefix.length).split(SEPARATOR);
  if (!payload || !given || extra !== undefined || given !== (await signature(scheme, payload, secret))) {
    return null;
  }

  const bytes = fromBase64Url(payload);
  try {
    const claims = bytes && (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>);

    return claims && typeof claims.exp === 'number' && claims.exp > nowMs ? (claims as Record<string, unknown> & { exp: number }) : null;
  } catch {
    return null;
  }
}
