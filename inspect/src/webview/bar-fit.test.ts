import { describe, expect, it } from 'vitest';
import { fittedTabs } from './bar-fit';

const tabs = [
  { id: 'home', width: 120 },
  { id: 'changes', width: 120 },
  { id: 'about', width: 120 }
];

describe('tabs in a bar short of room', () => {
  it('keeps every name while they fit', () => {
    expect(fittedTabs(tabs, 'about', 400)).toEqual({ small: [], rest: [] });
  });

  it('turns the tabs not in use into icons, never cutting a name', () => {
    expect(fittedTabs(tabs, 'about', 300)).toEqual({ small: ['changes'], rest: [] });
    expect(fittedTabs(tabs, 'about', 220)).toEqual({ small: ['changes', 'home'], rest: [] });
  });

  it('lists the ones left over in the menu and keeps the open one', () => {
    expect(fittedTabs(tabs, 'about', 170)).toEqual({ small: ['changes', 'home'], rest: ['changes', 'home'] });
    expect(fittedTabs(tabs, 'about', 40)).toEqual({ small: ['changes', 'home'], rest: ['changes', 'home'] });
  });
});
