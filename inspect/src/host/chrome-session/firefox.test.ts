import { describe, expect, it } from 'vitest';
import { firefoxFiles } from '../../../test/fixtures/chrome-cookies/firefox';
import { firefoxCookies, defaultProfile } from './firefox';
import { applyWal } from './wal';

const LOCAL = { hostname: 'localhost' };
const NOW = 1_800_000_000;

describe('firefoxCookies', () => {
  it('reads host, name, value and path of the asked host only', () => {
    const { db } = firefoxFiles([{ host: 'localhost', name: 'sid', value: 'abc', path: '/app' }, { host: 'example.com', name: 'bank', value: 'secret' }, { host: '.mozilla.org', name: 'fx', value: 'secret' }]);

    expect(firefoxCookies(db, LOCAL, NOW)).toEqual([{ name: 'sid', value: 'abc', path: '/app' }]);
  });

  it('matches the parent domain of a staging host', () => {
    const { db } = firefoxFiles([{ host: '.example.com', name: 'parent', value: '1' }, { host: 'other.example.com', name: 'sibling', value: '2' }]);

    expect(firefoxCookies(db, { hostname: 'staging.example.com' }, NOW).map((c) => c.name)).toEqual(['parent']);
  });

  it('drops expired cookies whether expiry is in seconds or milliseconds', () => {
    const { db } = firefoxFiles([
      { host: 'localhost', name: 'oldSeconds', value: '1', expiry: NOW - 5 },
      { host: 'localhost', name: 'oldMillis', value: '1', expiry: (NOW - 5) * 1000 },
      { host: 'localhost', name: 'liveSeconds', value: '2', expiry: NOW + 5 },
      { host: 'localhost', name: 'liveMillis', value: '2', expiry: (NOW + 5) * 1000 }
    ]);

    expect(firefoxCookies(db, LOCAL, NOW).map((c) => c.name)).toEqual(['liveSeconds', 'liveMillis']);
  });
});

describe('applyWal', () => {
  it('brings in the rows that only the write-ahead log holds', () => {
    const { db, wal } = firefoxFiles([{ host: 'localhost', name: 'sid', value: 'fresh' }], { wal: true });

    expect(firefoxCookies(db, LOCAL, NOW)).toEqual([]);
    expect(firefoxCookies(applyWal(db, wal!), LOCAL, NOW)).toEqual([{ name: 'sid', value: 'fresh', path: '/' }]);
  });

  it('leaves the database alone when there is no log', () => {
    const { db } = firefoxFiles([{ host: 'localhost', name: 'sid', value: 'a' }]);

    expect(applyWal(db, null)).toBe(db);
  });

  it('ignores a log that is not for this database', () => {
    const { db } = firefoxFiles([{ host: 'localhost', name: 'sid', value: 'a' }]);

    expect(firefoxCookies(applyWal(db, new Uint8Array(100)), LOCAL, NOW)).toHaveLength(1);
  });
});

describe('defaultProfile', () => {
  const INI = `[Install4F96D1932A9F858E]
Default=Profiles/abc.default-release
Locked=1

[Profile1]
Name=default
IsRelative=1
Path=Profiles/xyz.default

[Profile0]
Name=default-release
IsRelative=1
Path=Profiles/abc.default-release
Default=1

[General]
StartWithLastProfile=1
`;

  it('prefers the Install section', () => {
    expect(defaultProfile(INI.replace('Default=1\n', ''))).toBe('Profiles/abc.default-release');
  });

  it('falls back to the profile marked Default=1', () => {
    expect(defaultProfile(INI.replace(/\[Install[^\]]*\]\nDefault=[^\n]*\nLocked=1\n/, ''))).toBe('Profiles/abc.default-release');
  });

  it('keeps an absolute path as it is', () => {
    expect(defaultProfile('[Profile0]\nIsRelative=0\nPath=/data/ff\nDefault=1\n')).toBe('/data/ff');
  });

  it('answers null when nothing is the default', () => {
    expect(defaultProfile('[Profile0]\nIsRelative=1\nPath=Profiles/a\n')).toBeNull();
  });
});
