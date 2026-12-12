import { createRequire } from 'node:module';
import { createCipheriv, createHash, pbkdf2Sync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Row = { host: string; name: string; value: string; path?: string; expiresUtc?: number; encrypted?: boolean };

export const FIXTURE_PASSWORD = 'fixture-keychain-password';

const WINDOWS_TO_UNIX_EPOCH_SECONDS = 11644473600;
const MICROSECONDS = 1_000_000;
const PREFIX_FROM_VERSION = 24;

export const chromeTime = (unixSeconds: number) => (unixSeconds + WINDOWS_TO_UNIX_EPOCH_SECONDS) * MICROSECONDS;

export function encrypt(plain: Buffer, password: string): Buffer {
  const key = pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1');
  const cipher = createCipheriv('aes-128-cbc', key, Buffer.alloc(16, ' '));
  return Buffer.concat([Buffer.from('v10'), cipher.update(plain), cipher.final()]);
}

function sealed(row: Row, password: string, version: number): Buffer {
  const prefix = version >= PREFIX_FROM_VERSION ? createHash('sha256').update(row.host).digest() : Buffer.alloc(0);
  return encrypt(Buffer.concat([prefix, Buffer.from(row.value)]), password);
}

export async function cookiesDb(rows: Row[], { password = FIXTURE_PASSWORD, version = 24 } = {}): Promise<Uint8Array> {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
  const dir = mkdtempSync(join(tmpdir(), 'cookies-fixture-'));
  const file = join(dir, 'Cookies');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE meta(key LONGVARCHAR NOT NULL UNIQUE PRIMARY KEY, value LONGVARCHAR);
    CREATE TABLE cookies(creation_utc INTEGER NOT NULL, host_key TEXT NOT NULL, top_frame_site_key TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, encrypted_value BLOB NOT NULL, path TEXT NOT NULL, expires_utc INTEGER NOT NULL, is_secure INTEGER NOT NULL, is_httponly INTEGER NOT NULL);`);
  db.prepare('INSERT INTO meta VALUES (?, ?)').run('version', String(version));
  const insert = db.prepare('INSERT INTO cookies VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  rows.forEach((row, index) => {
    const encrypted = row.encrypted ?? true;
    insert.run(index + 1, row.host, '', row.name, encrypted ? '' : row.value, encrypted ? sealed(row, password, version) : Buffer.alloc(0), row.path ?? '/', row.expiresUtc ?? 0, 0, 1);
  });
  db.close();
  const bytes = new Uint8Array(readFileSync(file));
  rmSync(dir, { recursive: true, force: true });

  return bytes;
}
