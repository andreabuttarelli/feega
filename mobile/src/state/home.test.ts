import { describe, expect, it } from 'vitest';
import { HomeView, agoLine, homeViewOf, tintOf } from './home';

describe('homeViewOf', () => {
  it('shows the grid when a subscriber has projects', () => {
    expect(homeViewOf({ subscribed: true, count: 2 })).toBe(HomeView.Grid);
  });

  it('shows the empty box when a subscriber has none', () => {
    expect(homeViewOf({ subscribed: true, count: 0 })).toBe(HomeView.Empty);
  });

  it('offers Cloud to someone not subscribed, even with projects on a computer', () => {
    expect(homeViewOf({ subscribed: false, count: 0 })).toBe(HomeView.Locked);
    expect(homeViewOf({ subscribed: false, count: 3 })).toBe(HomeView.Grid);
  });
});

describe('agoLine', () => {
  it('says working now for a live project', () => {
    expect(agoLine('2h', true)).toBe('working now');
  });

  it('spells the short time out', () => {
    expect(agoLine('now', false)).toBe('just now');
    expect(agoLine('5m', false)).toBe('5 min ago');
    expect(agoLine('2h', false)).toBe('2 h ago');
    expect(agoLine('1d', false)).toBe('yesterday');
    expect(agoLine('3d', false)).toBe('3 d ago');
  });
});

describe('tintOf', () => {
  it('gives a project the same colour every time', () => {
    expect(tintOf('bakery')).toEqual(tintOf('bakery'));
  });

  it('pairs a background with a readable ink', () => {
    expect(tintOf('leads')).toMatchObject({ background: expect.stringMatching(/^#/), ink: expect.stringMatching(/^#/) });
  });
});
