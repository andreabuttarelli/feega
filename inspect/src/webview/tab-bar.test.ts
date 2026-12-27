import { describe, expect, it } from 'vitest';
import { SideTab } from './chat-layout';
import { newTab, parsed, remembered } from './tab-bar';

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
