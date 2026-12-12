import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type FirefoxRow = { host: string; name: string; value: string; path?: string; expiry?: number };

export type FirefoxFiles = { db: Uint8Array; wal: Uint8Array | null };

const NEVER = 4_000_000_000;

export function firefoxFiles(rows: FirefoxRow[], { wal = false } = {}): FirefoxFiles {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
  const dir = mkdtempSync(join(tmpdir(), 'firefox-fixture-'));
  const file = join(dir, 'cookies.sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;');
  db.exec('CREATE TABLE moz_cookies(id INTEGER PRIMARY KEY, originAttributes TEXT NOT NULL DEFAULT "", name TEXT, value TEXT, host TEXT, path TEXT, expiry INTEGER, lastAccessed INTEGER, creationTime INTEGER, isSecure INTEGER, isHttpOnly INTEGER)');
  if (wal) {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }
  const insert = db.prepare('INSERT INTO moz_cookies(name, value, host, path, expiry, lastAccessed, creationTime, isSecure, isHttpOnly) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 1)');
  rows.forEach((row) => insert.run(row.name, row.value, row.host, row.path ?? '/', row.expiry ?? NEVER));
  const files: FirefoxFiles = { db: new Uint8Array(readFileSync(file)), wal: existsSync(`${file}-wal`) && wal ? new Uint8Array(readFileSync(`${file}-wal`)) : null };
  if (!wal) {
    db.close();
    files.db = new Uint8Array(readFileSync(file));
  } else {
    copyFileSync(file, join(dir, 'copy.sqlite'));
    db.close();
  }
  rmSync(dir, { recursive: true, force: true });

  return files;
}
