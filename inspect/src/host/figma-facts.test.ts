import { describe, expect, it } from 'vitest';
import { pagesFacts } from './figma-facts';

describe('what the project already has, for the Figma import', () => {
  it('takes the static top-level routes and the board folders, and leaves dynamic and nested ones free', () => {
    const facts = pagesFacts({
      routes: [{ route: '/', dynamic: false }, { route: '/about', dynamic: false }, { route: '/blog/[slug]', dynamic: true }, { route: '/docs/intro', dynamic: false }],
      boards: ['pricing', 'notes'],
      srcApp: true
    });

    expect(facts).toEqual({ taken: ['about'], boards: ['pricing', 'notes'], srcApp: true });
  });
});
