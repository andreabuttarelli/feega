import { describe, expect, it } from 'vitest';
import { binaryCookies } from '../../../test/fixtures/chrome-cookies/safari';
import { safariCookies } from './binarycookies';

const LOCAL = { hostname: 'localhost' };
const NOW = 1_800_000_000;

describe('safariCookies', () => {
  it('reads name, value and path', () => {
    const file = binaryCookies([[{ host: 'localhost', name: 'sid', value: 'abc', path: '/app' }]]);

    expect(safariCookies(file, LOCAL, NOW)).toEqual([{ name: 'sid', value: 'abc', path: '/app' }]);
  });

  it('reads every page of the file', () => {
    const file = binaryCookies([[{ host: 'localhost', name: 'a', value: '1' }], [{ host: 'localhost', name: 'b', value: '2' }, { host: 'localhost', name: 'c', value: '3' }]]);

    expect(safariCookies(file, LOCAL, NOW).map((c) => c.name)).toEqual(['a', 'b', 'c']);
  });

  it('keeps only the asked host and its parent domains', () => {
    const file = binaryCookies([[
      { host: 'localhost', name: 'mine', value: '1' },
      { host: 'example.com', name: 'bank', value: 'secret' },
      { host: '.apple.com', name: 'icloud', value: 'secret' }
    ]]);

    expect(safariCookies(file, LOCAL, NOW).map((c) => c.name)).toEqual(['mine']);
    expect(safariCookies(file, { hostname: 'staging.apple.com' }, NOW).map((c) => c.name)).toEqual(['icloud']);
  });

  it('drops expired cookies', () => {
    const file = binaryCookies([[{ host: 'localhost', name: 'old', value: '1', expiresUnix: NOW - 5 }, { host: 'localhost', name: 'live', value: '2', expiresUnix: NOW + 5 }]]);

    expect(safariCookies(file, LOCAL, NOW).map((c) => c.name)).toEqual(['live']);
  });

  it('answers nothing for bytes that are not a cookie file', () => {
    expect(safariCookies(Buffer.from('not cookies at all'), LOCAL, NOW)).toEqual([]);
  });
});
