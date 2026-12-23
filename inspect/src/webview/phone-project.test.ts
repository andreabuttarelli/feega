import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { SEARCH_OVER, boardItems, flowItems, pageItems, searchItems, searchShown } from './phone-project';

const NO_IMAGE = () => null;

describe('pageItems', () => {
  it('names each page the way the top bar does and marks the open one', () => {
    const items = pageItems([{ route: '/', current: true }, { route: '/pricing', current: false }], NO_IMAGE);

    expect(items).toEqual([
      { id: '/', name: 'home', note: '/', current: true, image: null },
      { id: '/pricing', name: 'pricing', note: '/pricing', current: false, image: null }
    ]);
  });

  it('leaves out pages made of a pattern, which cannot be opened as they are', () => {
    expect(pageItems([{ route: '/blog/[slug]', current: false, dynamic: true }], NO_IMAGE)).toEqual([]);
  });

  it('shows the snapshot taken of the page', () => {
    const items = pageItems([{ route: '/about', current: false }], (route) => `snap:${route}`);

    expect(items[0].image).toBe('snap:/about');
  });
});

describe('boardItems', () => {
  it('lists the boards by title, counting items, the open one marked', () => {
    const items = boardItems([{ id: 'b1', title: 'Launch post', items: [] }, { id: 'b2', title: 'Ads', items: [{ kind: ItemKind.Text, content: 'hi' }] }], 'b2');

    expect(items).toEqual([
      { id: 'b1', name: 'Launch post', note: 'empty', current: false, image: null },
      { id: 'b2', name: 'Ads', note: '1 item', current: true, image: null }
    ]);
  });

  it('uses the first picture on the board as its thumbnail', () => {
    const items = boardItems([{ id: 'b1', title: 'Moodboard', items: [{ kind: ItemKind.Text, content: 'a' }, { kind: ItemKind.Image, content: 'data:image/png;base64,x' }] }], null);

    expect(items[0].image).toBe('data:image/png;base64,x');
    expect(items[0].note).toBe('2 items');
  });
});

describe('flowItems', () => {
  it('lists the flows by name', () => {
    expect(flowItems([{ slug: 'signup', name: 'Sign up' }])).toEqual([{ id: 'signup', name: 'Sign up', note: '', current: false, image: null }]);
  });
});

describe('searchItems', () => {
  const items = pageItems([{ route: '/', current: true }, { route: '/pricing', current: false }, { route: '/about/team', current: false }], NO_IMAGE);

  it('matches the name or the address, ignoring case', () => {
    expect(searchItems(items, 'PRIC').map((item) => item.id)).toEqual(['/pricing']);
    expect(searchItems(items, 'team').map((item) => item.id)).toEqual(['/about/team']);
  });

  it('keeps everything for an empty query', () => {
    expect(searchItems(items, '  ')).toEqual(items);
  });
});

describe('searchShown', () => {
  it('appears only past twelve items', () => {
    expect(searchShown(SEARCH_OVER)).toBe(false);
    expect(searchShown(SEARCH_OVER + 1)).toBe(true);
  });
});
