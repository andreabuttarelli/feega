import { createDecipheriv, createHash, pbkdf2Sync, timingSafeEqual } from 'node:crypto';
import { hostMatches, type HostFilter } from './host-match';
import { tableRows, type TableRow } from './sqlite';

export type Cookie = { name: string; value: string; path: string };

const ENCRYPTED_PREFIX = 'v10';
const SALT = 'saltysalt';
const ITERATIONS = 1003;
const KEY_BYTES = 16;
const IV = Buffer.alloc(16, ' ');
const HASH_PREFIX_FROM_VERSION = 24;
const HASH_BYTES = 32;
const WINDOWS_TO_UNIX_EPOCH_SECONDS = 11644473600;
const MICROSECONDS = 1_000_000;
const SESSION_COOKIE = 0;

export const keyFromPassword = (password: string) => pbkdf2Sync(password, SALT, ITERATIONS, KEY_BYTES, 'sha1');

function expired(expiresUtc: number, nowSeconds: number): boolean {
  return expiresUtc !== SESSION_COOKIE && expiresUtc / MICROSECONDS - WINDOWS_TO_UNIX_EPOCH_SECONDS <= nowSeconds;
}

function unsealed(blob: Buffer, hostKey: string, key: Buffer, version: number): string | null {
  const decipher = createDecipheriv('aes-128-cbc', key, IV);
  const plain = (() => {
    try {
      return Buffer.concat([decipher.update(blob.subarray(ENCRYPTED_PREFIX.length)), decipher.final()]);
    } catch {
      return null;
    }
  })();
  if (!plain || version < HASH_PREFIX_FROM_VERSION) {
    return plain?.toString('utf8') ?? null;
  }
  const expected = createHash('sha256').update(hostKey).digest();
  const matches = plain.length >= HASH_BYTES && timingSafeEqual(plain.subarray(0, HASH_BYTES), expected);

  return matches ? plain.subarray(HASH_BYTES).toString('utf8') : null;
}

function valueOf(row: TableRow, key: Buffer, version: number): string | null {
  const blob = row.encrypted_value;
  if (Buffer.isBuffer(blob) && blob.length > 0) {
    return blob.subarray(0, ENCRYPTED_PREFIX.length).toString() === ENCRYPTED_PREFIX ? unsealed(blob, String(row.host_key), key, version) : null;
  }

  return typeof row.value === 'string' && row.value !== '' ? row.value : null;
}

const versionOf = (db: Uint8Array) => Number(tableRows(db, 'meta').find((row) => row.key === 'version')?.value ?? 0);

export type Decrypted = { cookies: Cookie[]; failed: number };

export function decryptedCookies(db: Uint8Array, key: Buffer, filter: HostFilter, nowSeconds = Date.now() / 1000): Decrypted {
  const version = versionOf(db);
  const rows = tableRows(db, 'cookies').filter((row) => hostMatches(String(row.host_key), filter) && !expired(Number(row.expires_utc), nowSeconds));
  const cookies: Cookie[] = [];
  let failed = 0;
  rows.forEach((row) => {
    const value = valueOf(row, key, version);
    if (value === null) {
      failed += 1;
      return;
    }
    cookies.push({ name: String(row.name), value, path: String(row.path) });
  });

  return { cookies, failed };
}

export const cookiesOf = (db: Uint8Array, password: string, filter: HostFilter, nowSeconds = Date.now() / 1000): Cookie[] => decryptedCookies(db, keyFromPassword(password), filter, nowSeconds).cookies;
