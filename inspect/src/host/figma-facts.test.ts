import { describe, expect, it } from 'vitest';
import { RootPage } from './figma-components';
import { boardsOf, pagesFacts, rootPageOf } from './figma-facts';

describe('what the project already has, for the Figma import', () => {
  it('takes the static top-level routes and the board folders, and leaves dynamic and nested ones free', () => {
    const facts = pagesFacts({
      routes: [{ route: '/', dynamic: false }, { route: '/about', dynamic: false }, { route: '/blog/[slug]', dynamic: true }, { route: '/docs/intro', dynamic: false }],
      boards: ['pricing', 'notes'],
      srcApp: true,
      root: RootPage.Free
    });

    expect(facts).toEqual({ taken: ['about'], boards: ['pricing', 'notes'], srcApp: true, root: RootPage.Free });
  });
});

describe('boards already on disk', () => {
  it('ignores folders left empty by an undo', async () => {
    const present = new Set(['pricing/board.json']);

    const boards = await boardsOf(['pricing', 'sign-in'], async (path) => present.has(path));

    expect(boards).toEqual(['pricing']);
  });
});

describe('the page at /', () => {
  it('is free when there is none', () => {
    expect(rootPageOf(null)).toBe(RootPage.Free);
  });

  it('is the framework starter when it still says so', () => {
    expect(rootPageOf('<h1>Welcome to SvelteKit</h1>\n<p>Visit <a href="https://svelte.dev/docs/kit">svelte.dev/docs/kit</a></p>')).toBe(RootPage.Starter);
    expect(rootPageOf('<p>Get started by editing <code>src/app/page.tsx</code></p>')).toBe(RootPage.Starter);
    expect(rootPageOf('<h1>Vite + React</h1><button>count is {count}</button>')).toBe(RootPage.Starter);
  });

  it('is yours when it is anything else', () => {
    expect(rootPageOf('<h1>Acme, plumbing since 1994</h1>')).toBe(RootPage.Yours);
  });

  it('only a root that is yours takes the empty route', () => {
    const root = { route: '/', dynamic: false };

    expect(pagesFacts({ routes: [root], boards: [], srcApp: false, root: RootPage.Yours }).taken).toEqual(['']);
    expect(pagesFacts({ routes: [root], boards: [], srcApp: false, root: RootPage.Starter }).taken).toEqual([]);
  });
});
