import { describe, expect, it } from 'vitest';
import { chromeTime, cookiesDb, FIXTURE_PASSWORD } from '../../../test/fixtures/chrome-cookies/make';
import { cookiesOf } from './cookies';

const LOCAL = { hostname: 'localhost' };
const NOW = 1_800_000_000;

describe('cookiesOf', () => {
  it('decrypts v10 values', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'sid', value: 'abc123' }], { version: 23 });

    expect(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW)).toEqual([{ name: 'sid', value: 'abc123', path: '/' }]);
  });

  it('strips the host hash that Chrome 130 puts before the value', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'sid', value: 'abc123' }], { version: 24 });

    expect(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW)).toEqual([{ name: 'sid', value: 'abc123', path: '/' }]);
  });

  it('reads a plain value that was never encrypted', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'theme', value: 'dark', encrypted: false }]);

    expect(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW)).toEqual([{ name: 'theme', value: 'dark', path: '/' }]);
  });

  it('reads a localhost session when the app is on 127.0.0.1', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'sid', value: '1' }]);

    expect(cookiesOf(db, FIXTURE_PASSWORD, { hostname: '127.0.0.1' }, NOW).map((cookie) => cookie.name)).toEqual(['sid']);
  });

  it('keeps only the cookies of the asked host', async () => {
    const db = await cookiesDb([
      { host: 'localhost', name: 'mine', value: '1' },
      { host: 'example.com', name: 'bank', value: 'secret' },
      { host: '.google.com', name: 'SID', value: 'secret' },
      { host: 'notlocalhost', name: 'near', value: 'secret' }
    ]);

    expect(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW).map((c) => c.name)).toEqual(['mine']);
  });

  it('matches a domain cookie of the staging host parent, not a sibling', async () => {
    const db = await cookiesDb([
      { host: '.example.com', name: 'parent', value: '1' },
      { host: 'staging.example.com', name: 'own', value: '2' },
      { host: 'other.example.com', name: 'sibling', value: '3' },
      { host: 'example.com', name: 'bare', value: '4' }
    ]);

    expect(cookiesOf(db, FIXTURE_PASSWORD, { hostname: 'staging.example.com' }, NOW).map((c) => c.name).sort()).toEqual(['own', 'parent']);
  });

  it('drops expired cookies and keeps session ones', async () => {
    const db = await cookiesDb([
      { host: 'localhost', name: 'old', value: '1', expiresUtc: chromeTime(NOW - 10) },
      { host: 'localhost', name: 'fresh', value: '2', expiresUtc: chromeTime(NOW + 10) },
      { host: 'localhost', name: 'session', value: '3' }
    ]);

    expect(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW).map((c) => c.name).sort()).toEqual(['fresh', 'session']);
  });

  it('skips what the password cannot open', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'sid', value: 'abc' }]);

    expect(cookiesOf(db, 'another password', LOCAL, NOW)).toEqual([]);
  });

  it('reads a table spread over many pages with values larger than a page', async () => {
    const big = 'x'.repeat(9000);
    const rows = Array.from({ length: 400 }, (_, i) => ({ host: i % 2 ? 'localhost' : 'example.com', name: `c${i}`, value: i === 399 ? big : `v${i}` }));
    const db = await cookiesDb(rows);

    const found = cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW);

    expect(found).toHaveLength(200);
    expect(found.find((c) => c.name === 'c399')?.value).toBe(big);
    expect(found.find((c) => c.name === 'c1')?.value).toBe('v1');
  });

  it('returns plain objects with nothing but name, value and path', async () => {
    const db = await cookiesDb([{ host: 'localhost', name: 'sid', value: 'abc', path: '/app' }]);

    expect(Object.keys(cookiesOf(db, FIXTURE_PASSWORD, LOCAL, NOW)[0]).sort()).toEqual(['name', 'path', 'value']);
  });
});
