import { describe, expect, it } from 'vitest';
import { NavItem, PHONE_BAR, PHONE_MENU, SHOWN_NAV, phoneTitleOf } from './nav';

describe('navigation', () => {
  it('offers only the download and the account settings', () => {
    expect(SHOWN_NAV).toEqual([NavItem.Download, NavItem.Settings]);
    expect(PHONE_BAR).toEqual(SHOWN_NAV);
    expect(PHONE_MENU).toEqual([]);
  });
});

describe('the title in the phone header', () => {
  it('names the home and every settings page', () => {
    expect(phoneTitleOf('/app')).toBeNull();
    expect(phoneTitleOf('/app/projects')).toBe(NavItem.Projects);
    expect(phoneTitleOf('/app/settings/billing')).toBe(NavItem.Settings);
  });

  it('leaves other pages with their own heading', () => {
    expect(phoneTitleOf('/app/links')).toBeNull();
    expect(phoneTitleOf('/app/hosts')).toBeNull();
  });
});
