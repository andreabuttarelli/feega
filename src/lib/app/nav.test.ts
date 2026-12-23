import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, NavItem, PHONE_BAR, PHONE_MENU, phoneTitleOf } from './nav';

describe('navigation on a phone', () => {
  it('puts only projects and settings in the floating bar', () => {
    expect(PHONE_BAR).toEqual([NavItem.Projects, NavItem.Settings]);
  });

  it('keeps links and studios one tap away in the account menu', () => {
    expect(PHONE_MENU).toEqual([NavItem.Links, NavItem.Studios]);
  });

  it('leaves out only the team page, already in the account menu, and the computer download', () => {
    const left = NAV_ITEMS.map((item) => item.id).filter((id) => !PHONE_BAR.includes(id) && !PHONE_MENU.includes(id));

    expect(left).toEqual([NavItem.Team, NavItem.Download]);
  });
});

describe('the title in the phone header', () => {
  it('names the home and every settings page', () => {
    expect(phoneTitleOf('/app')).toBe(NavItem.Projects);
    expect(phoneTitleOf('/app/settings/billing')).toBe(NavItem.Settings);
  });

  it('leaves other pages with their own heading', () => {
    expect(phoneTitleOf('/app/links')).toBeNull();
    expect(phoneTitleOf('/app/hosts')).toBeNull();
  });
});
