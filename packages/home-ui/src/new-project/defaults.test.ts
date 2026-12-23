import { describe, expect, it } from 'vitest';
import { defaultsFor, followRequest, nameOf } from './defaults';
import { NOCTURNE_REQUEST } from './fixtures';
import { Framework } from './model';

const DOCS = '/Users/marta/Documents';

describe('new project defaults', () => {
  it('takes the name from the request', () => {
    expect(nameOf(NOCTURNE_REQUEST)).toBe('nocturne');
    expect(nameOf('a portfolio for my ceramics studio')).toBe('portfolio-for-my-ceramics');
  });

  it('never ends up without a name', () => {
    expect(defaultsFor('', DOCS).name).toBe('new-project');
    expect(defaultsFor('???', DOCS).name).toBe('new-project');
  });

  it('puts the project in Documents', () => {
    expect(defaultsFor('a site', DOCS).folder).toBe(DOCS);
  });

  it('picks a framework from the kind of thing asked for', () => {
    expect(defaultsFor('a dashboard for orders', DOCS).framework).toBe(Framework.ReactVite);
    expect(defaultsFor('a blog about trains', DOCS).framework).toBe(Framework.Astro);
    expect(defaultsFor(NOCTURNE_REQUEST, DOCS).framework).toBe(Framework.Next);
  });

  it('keeps a name the person edited while the request keeps changing', () => {
    const edited = { framework: Framework.Next, folder: DOCS, name: 'my-trains' };
    expect(followRequest(edited, 'a site', 'a site for trains', DOCS).name).toBe('my-trains');
    const automatic = defaultsFor('a site', DOCS);
    expect(followRequest(automatic, 'a site', 'a site for trains', DOCS).name).toBe('site-for-trains');
    expect(followRequest(automatic, 'a site', NOCTURNE_REQUEST, DOCS).name).toBe('nocturne');
  });
});
