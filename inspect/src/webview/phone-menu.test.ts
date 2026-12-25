import { describe, expect, it } from 'vitest';
import { phoneLinkOf } from './phone-menu';
import { TESTFLIGHT_URL } from './testflight';

const LINK = 'https://testflight.apple.com/join/AbC123xyz';
const TAURI = { foldersOnly: true } as const;
const ELECTRON = {};

describe('phoneLinkOf', () => {
  it('shipped link is empty until the TestFlight link exists', () => {
    expect(TESTFLIGHT_URL).toBe('');
  });

  it('empty link in Tauri shows no icon', () => {
    expect(phoneLinkOf('', TAURI)).toBeNull();
  });

  it('valid link in Tauri shows the icon', () => {
    expect(phoneLinkOf(LINK, TAURI)).toBe(LINK);
  });

  it('same link outside Tauri shows no icon', () => {
    expect(phoneLinkOf(LINK, undefined)).toBeNull();
    expect(phoneLinkOf(LINK, ELECTRON)).toBeNull();
  });

  it('a link that is not a TestFlight join link shows no icon', () => {
    expect(phoneLinkOf('https://example.com/join/abc', TAURI)).toBeNull();
    expect(phoneLinkOf('http://testflight.apple.com/join/abc', TAURI)).toBeNull();
  });
});
