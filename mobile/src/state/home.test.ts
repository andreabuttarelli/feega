import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { HomeView, agoLine, gridRowsOf, homeViewOf, tintOf } from './home';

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

  it('spreads different projects over the six colours', () => {
    const names = ['feega-site', 'shop', 'atlas-docs', 'journal', 'studio-pages', 'notes-app', 'leads', 'bakery', 'portfolio', 'landing', 'blog', 'docs'];

    expect(new Set(names.map((name) => tintOf(name).background)).size).toBeGreaterThanOrEqual(4);
  });

  it('pairs a background with a readable ink', () => {
    expect(tintOf('leads')).toMatchObject({ background: expect.stringMatching(/^#/), ink: expect.stringMatching(/^#/) });
  });
});

describe('gridRowsOf', () => {
  const row = (id: string, where: Home): ProjectRow => ({ id, name: id, framework: null, activity: '1h', usedAt: 0, by: null, where, live: false });
  const rows = [row('a', Home.Computer), row('b', Home.Cloud), row('c', Home.Computer), row('d', Home.Cloud)];

  it('puts Cloud projects first and hides computer projects while the computer is off', () => {
    expect(gridRowsOf(rows, false).map((one) => one.id)).toEqual(['b', 'd']);
  });

  it('adds the computer projects after the Cloud ones while the computer is connected', () => {
    expect(gridRowsOf(rows, true).map((one) => one.id)).toEqual(['b', 'd', 'a', 'c']);
  });
});
