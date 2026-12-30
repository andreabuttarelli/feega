import { describe, expect, it } from 'vitest';
import { readUpdate } from './update-info';

const UPDATE_URL = 'https://oh.feega.app/download/android/latest.json';
const VALID_HASH = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';

const validPayload = {
  versionCode: 12,
  version: '0.14.0',
  file: '/download/android/feega-0.14.0.apk',
  sha256: VALID_HASH
};

describe('readUpdate', () => {
  it('resolves a relative file path against the update url', () => {
    expect(readUpdate(validPayload, UPDATE_URL, 11)).toEqual({
      versionCode: 12,
      version: '0.14.0',
      url: 'https://oh.feega.app/download/android/feega-0.14.0.apk',
      sha256: VALID_HASH
    });
  });

  it('accepts an absolute file url with the same origin', () => {
    const payload = { ...validPayload, file: 'https://oh.feega.app/apk/feega-0.14.0.apk' };

    expect(readUpdate(payload, UPDATE_URL, 1)).toEqual({
      versionCode: 12,
      version: '0.14.0',
      url: 'https://oh.feega.app/apk/feega-0.14.0.apk',
      sha256: VALID_HASH
    });
  });

  it('lowercases an uppercase sha256 hash', () => {
    const payload = { ...validPayload, sha256: VALID_HASH.toUpperCase() };

    expect(readUpdate(payload, UPDATE_URL, 1)?.sha256).toBe(VALID_HASH);
  });

  it('rejects a file on a different origin', () => {
    const payload = { ...validPayload, file: 'https://evil.example/feega.apk' };

    expect(readUpdate(payload, UPDATE_URL, 1)).toBeNull();
  });

  it('rejects a version code not higher than installed', () => {
    expect(readUpdate(validPayload, UPDATE_URL, 12)).toBeNull();
    expect(readUpdate(validPayload, UPDATE_URL, 20)).toBeNull();
  });

  it('rejects non-positive or non-integer version codes', () => {
    expect(readUpdate({ ...validPayload, versionCode: 0 }, UPDATE_URL, 0)).toBeNull();
    expect(readUpdate({ ...validPayload, versionCode: -3 }, UPDATE_URL, -5)).toBeNull();
    expect(readUpdate({ ...validPayload, versionCode: 12.5 }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, versionCode: '12' }, UPDATE_URL, 1)).toBeNull();
  });

  it('rejects invalid sha256 values', () => {
    expect(readUpdate({ ...validPayload, sha256: 'abc' }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, sha256: 'z'.repeat(64) }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, sha256: 123 }, UPDATE_URL, 1)).toBeNull();
  });

  it('rejects empty or overly long version strings', () => {
    expect(readUpdate({ ...validPayload, version: '' }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, version: '   ' }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, version: '1'.repeat(33) }, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate({ ...validPayload, version: 14 }, UPDATE_URL, 1)).toBeNull();
  });

  it('rejects non-object payloads and invalid urls', () => {
    expect(readUpdate(null, UPDATE_URL, 1)).toBeNull();
    expect(readUpdate([], UPDATE_URL, 1)).toBeNull();
    expect(readUpdate('bad', UPDATE_URL, 1)).toBeNull();
    expect(readUpdate(validPayload, 'not-a-url', 1)).toBeNull();
    expect(readUpdate(validPayload, 'ftp://oh.feega.app/latest.json', 1)).toBeNull();
    expect(readUpdate({ ...validPayload, file: '' }, UPDATE_URL, 1)).toBeNull();
  });
});
