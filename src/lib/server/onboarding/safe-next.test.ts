import { describe, expect, it } from 'vitest';
import { safeNext } from './onboarding';

describe('safeNext', () => {
  it('keeps a path inside the app', () => {
    expect(safeNext('/app/settings?x=1')).toBe('/app/settings?x=1');
  });

  it.each(['//evil.test', '/\\evil.test', 'https://evil.test', '/\t/evil.test', '/\n/evil.test', null, ''])('drops %j', (raw) => {
    expect(safeNext(raw)).toBe('/app');
  });
});
