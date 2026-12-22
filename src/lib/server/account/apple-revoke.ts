import { createPrivateKey, sign } from 'node:crypto';

export type AppleKey = { teamId: string; clientId: string; keyId: string; privateKey: string };

export enum RevokeResult {
  Revoked = 'revoked',
  NoKey = 'no_key',
  NoCode = 'no_code',
  Failed = 'failed'
}

type Send = (url: string, init: RequestInit) => Promise<Response>;

const APPLE_ORIGIN = 'https://appleid.apple.com';
const SECRET_LIFETIME_SECONDS = 300;
const MS_PER_SECOND = 1000;

const base64url = (value: Buffer | string): string => Buffer.from(value).toString('base64url');

export function appleKeyFrom(env: Record<string, string | undefined>): AppleKey | null {
  const { APPLE_TEAM_ID: teamId, APPLE_CLIENT_ID: clientId, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY: privateKey } = env;
  if (!teamId || !clientId || !keyId || !privateKey) {
    return null;
  }

  return { teamId, clientId, keyId, privateKey: privateKey.replace(/\\n/g, '\n') };
}

function clientSecretOf(key: AppleKey): string {
  const now = Math.floor(Date.now() / MS_PER_SECOND);
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: key.keyId }));
  const claims = base64url(JSON.stringify({ iss: key.teamId, iat: now, exp: now + SECRET_LIFETIME_SECONDS, aud: APPLE_ORIGIN, sub: key.clientId }));
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key: createPrivateKey(key.privateKey), dsaEncoding: 'ieee-p1363' });

  return `${header}.${claims}.${base64url(signature)}`;
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString()
});

async function refreshTokenOf(send: Send, key: AppleKey, secret: string, code: string): Promise<string | null> {
  const reply = await send(`${APPLE_ORIGIN}/auth/token`, form({ client_id: key.clientId, client_secret: secret, code, grant_type: 'authorization_code' }));
  if (!reply.ok) {
    return null;
  }

  const body = (await reply.json()) as { refresh_token?: string };

  return body.refresh_token ?? null;
}

export async function revokeApple({ code, key, send }: { code: string | null; key: AppleKey | null; send: Send }): Promise<RevokeResult> {
  if (!key) {
    return RevokeResult.NoKey;
  }

  if (!code) {
    return RevokeResult.NoCode;
  }

  try {
    const secret = clientSecretOf(key);
    const token = await refreshTokenOf(send, key, secret, code);
    if (!token) {
      return RevokeResult.Failed;
    }

    const revoked = await send(`${APPLE_ORIGIN}/auth/revoke`, form({ client_id: key.clientId, client_secret: secret, token, token_type_hint: 'refresh_token' }));

    return revoked.ok ? RevokeResult.Revoked : RevokeResult.Failed;
  } catch {
    return RevokeResult.Failed;
  }
}
