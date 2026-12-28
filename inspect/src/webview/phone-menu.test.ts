import { describe, expect, it } from 'vitest';
import { showsPhoneMenu } from './phone-menu';
import { IPHONE_APP_LINK } from '../../../packages/share-protocol/src/phone-link';

describe('showsPhoneMenu', () => {
  it('shows in the Tauri shell', () => {
    expect(showsPhoneMenu({ shell: 'tauri', foldersOnly: true })).toBe(true);
  });

  it('a Tauri bridge without foldersOnly still shows', () => {
    expect(showsPhoneMenu({ shell: 'tauri' })).toBe(true);
  });

  it('foldersOnly alone is not a Tauri marker', () => {
    expect(showsPhoneMenu({ foldersOnly: true })).toBe(false);
  });

  it('hides outside the desktop shell and in Electron', () => {
    expect(showsPhoneMenu(undefined)).toBe(false);
    expect(showsPhoneMenu({})).toBe(false);
  });

  it('the link is the fixed site address', () => {
    expect(IPHONE_APP_LINK).toBe('https://www.feega.app/download/mobile/apple');
  });
});
