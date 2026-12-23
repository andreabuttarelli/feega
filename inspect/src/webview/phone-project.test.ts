import { describe, expect, it } from 'vitest';
import { boardItems, flowItems, pageItems } from './phone-project';

describe('pageItems', () => {
  it('names each page the way the top bar does and marks the open one', () => {
    const items = pageItems([{ route: '/', current: true }, { route: '/pricing', current: false }]);

    expect(items).toEqual([
      { id: '/', name: 'home', note: '/', current: true },
      { id: '/pricing', name: 'pricing', note: '/pricing', current: false }
    ]);
  });

  it('leaves out pages made of a pattern, which cannot be opened as they are', () => {
    expect(pageItems([{ route: '/blog/[slug]', current: false, dynamic: true }])).toEqual([]);
  });
});

describe('boardItems', () => {
  it('lists the boards by title, the open one marked', () => {
    expect(boardItems([{ id: 'b1', title: 'Launch post' }, { id: 'b2', title: 'Ads' }], 'b2')).toEqual([
      { id: 'b1', name: 'Launch post', note: '', current: false },
      { id: 'b2', name: 'Ads', note: '', current: true }
    ]);
  });
});

describe('flowItems', () => {
  it('lists the flows by name', () => {
    expect(flowItems([{ slug: 'signup', name: 'Sign up' }])).toEqual([{ id: 'signup', name: 'Sign up', note: '', current: false }]);
  });
});
