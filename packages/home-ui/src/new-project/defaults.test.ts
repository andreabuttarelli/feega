import { describe, expect, it } from 'vitest';
import { defaultsFor, followRequest, nameOf, projectName } from './defaults';
import { NOCTURNE_REQUEST } from './fixtures';
import { AUTOMATIC, Framework } from './model';

const DOCS = '/Users/marta/Documents';

describe('new project defaults', () => {
  it('takes the name from the request', () => {
    expect(nameOf(NOCTURNE_REQUEST)).toBe('nocturne');
    expect(nameOf('a portfolio for my ceramics studio')).toBe('portfolio-for-my-ceramics');
  });

  it('names the project after the look product name unless the person typed one', () => {
    const options = defaultsFor('a dashboard to follow the orders of my bakery', DOCS);

    expect(projectName(options, 'a dashboard to follow the orders of my bakery', 'Bakery')).toBe('bakery');
    expect(projectName({ ...options, name: 'my-orders' }, 'a dashboard to follow the orders of my bakery', 'Bakery')).toBe('my-orders');
    expect(projectName(options, 'a dashboard to follow the orders of my bakery', '???')).toBe(options.name);
  });

  it('never ends up without a name', () => {
    expect(defaultsFor('', DOCS).name).toBe('new-project');
    expect(defaultsFor('???', DOCS).name).toBe('new-project');
  });

  it('puts the project in Documents', () => {
    expect(defaultsFor('a site', DOCS).folder).toBe(DOCS);
  });

  it('leaves the framework to us until Options says otherwise', () => {
    expect(defaultsFor('a dashboard for orders', DOCS).framework).toBe(AUTOMATIC);
  });

  it('keeps a name the person edited while the request keeps changing', () => {
    const edited = { framework: Framework.Next, folder: DOCS, name: 'my-trains' };
    expect(followRequest(edited, 'a site', 'a site for trains', DOCS).name).toBe('my-trains');
    const automatic = defaultsFor('a site', DOCS);
    expect(followRequest(automatic, 'a site', 'a site for trains', DOCS).name).toBe('site-for-trains');
    expect(followRequest(automatic, 'a site', NOCTURNE_REQUEST, DOCS).name).toBe('nocturne');
  });
});
