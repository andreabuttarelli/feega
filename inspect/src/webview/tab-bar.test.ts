import { describe, expect, it } from 'vitest';
import { SideTab } from './chat-layout';
import { closed, newTab, parsed, remembered, reopened } from './tab-bar';

describe('closing the last tab', () => {
  it('leaves no tabs and can be reopened', () => {
    const page = newTab(SideTab.Page, null, 'page');
    const result = closed([page], page.id, page.id);

    expect(result.tabs).toEqual([]);
    expect(result.active).toBe('');
    expect(result.gone?.id).toBe(page.id);
    expect(reopened(result.tabs, remembered([], result.gone!)).tabs.map((tab) => tab.kind)).toEqual([SideTab.Page]);
  });
});

describe('saved tabs', () => {
  it('restores zero tabs as zero', () => {
    const saved = parsed(JSON.stringify({ tabs: [], active: '', closed: [] }));

    expect(saved?.tabs).toEqual([]);
    expect(saved?.active).toBe('');
  });

  it('returns nothing when nothing was saved', () => {
    expect(parsed(null)).toBeNull();
  });
});

describe('compare tab', () => {
  it('is not restored after a reload', () => {
    const page = newTab(SideTab.Page, null, 'page');
    const compare = newTab(SideTab.Compare, null, 'compare');
    const saved = parsed(JSON.stringify({ tabs: [page, compare], active: compare.id, closed: [] }));

    expect(saved?.tabs.map((tab) => tab.kind)).toEqual([SideTab.Page]);
    expect(saved?.active).toBe(page.id);
  });

  it('is not kept in the closed stack', () => {
    const compare = newTab(SideTab.Compare, null, 'compare');

    expect(remembered([], compare)).toEqual([]);
  });
});
