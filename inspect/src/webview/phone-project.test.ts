import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { SEARCH_OVER, boardItems, editsOf, flowItems, pageItems, searchItems, searchShown } from './phone-project';

const NO_IMAGE = () => null;
const NEVER = () => null;
const NOW = 10 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

describe('pageItems', () => {
  it('names each page the way the top bar does and marks the open one', () => {
    const items = pageItems([{ route: '/', current: true }, { route: '/pricing', current: false }], NO_IMAGE, NEVER, NOW);

    expect(items).toEqual([
      { id: '/', name: 'home', note: '', current: true, image: null },
      { id: '/pricing', name: 'pricing', note: '', current: false, image: null }
    ]);
  });

  it('leaves out pages made of a pattern, which cannot be opened as they are', () => {
    expect(pageItems([{ route: '/blog/[slug]', current: false, dynamic: true }], NO_IMAGE, NEVER, NOW)).toEqual([]);
  });

  it('shows the snapshot taken of the page', () => {
    const items = pageItems([{ route: '/about', current: false }], (route) => `snap:${route}`, NEVER, NOW);

    expect(items[0].image).toBe('snap:/about');
  });
});

describe('page notes', () => {
  const edited = (time: number, agent: boolean) => () => ({ time, agent });

  it('says working now while an agent edits the page', () => {
    const [item] = pageItems([{ route: '/', current: false }], NO_IMAGE, edited(NOW - 5_000, true), NOW);

    expect(item.note).toBe('working now');
  });

  it('says how long ago the page was last edited', () => {
    const [item] = pageItems([{ route: '/', current: false }], NO_IMAGE, edited(NOW - 2 * HOUR, false), NOW);

    expect(item.note).toBe('2 h ago');
  });

  it('shows the address only where two pages share a name', () => {
    const items = pageItems([{ route: '/blog', current: false }, { route: '/blog?page=2', current: false }], NO_IMAGE, NEVER, NOW);

    expect(items.map((one) => one.note)).toEqual(['/blog', '/blog?page=2']);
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
  const items = pageItems([{ route: '/', current: true }, { route: '/pricing', current: false }, { route: '/about/team', current: false }], NO_IMAGE, NEVER, NOW);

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

describe('editsOf', () => {
  it('keeps the latest edit of each page and who made it', () => {
    const edits = editsOf([
      { page: '/', time: 100, agent: false },
      { page: '/', time: 300, agent: true },
      { page: '/about', time: 200 },
      { time: 400 }
    ]);

    expect(edits).toEqual({ '/': { time: 300, agent: true }, '/about': { time: 200, agent: false } });
  });
});
