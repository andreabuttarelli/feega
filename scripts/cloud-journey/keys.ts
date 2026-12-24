import { createHmac, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MAIN_ENV_FILE } from './paths';

export const GOTRUE_JWT_SECRET = 'super-secret-jwt-token-with-at-least-32-characters-long';

const JWT_EXPIRY = 1983812996;
const KEY_BITS = 2048;

const b64 = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');

function signedFor(role: string): string {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ iss: 'supabase-demo', role, exp: JWT_EXPIRY });

  return `${head}.${body}.${createHmac('sha256', GOTRUE_JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`;
}

export const anonKey = (): string => signedFor('anon');

export const serviceKey = (): string => signedFor('service_role');

export function secretNamed(name: string): string {
  const line = readFileSync(MAIN_ENV_FILE, 'utf8').split('\n').find((one) => one.startsWith(`${name}=`));
  if (!line) {
    throw new Error(`${name} is not in ${MAIN_ENV_FILE}`);
  }

  return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
}

export const fakeGithubAppKey = (): string => generateKeyPairSync('rsa', { modulusLength: KEY_BITS, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } }).privateKey;
