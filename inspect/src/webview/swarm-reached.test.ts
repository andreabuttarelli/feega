import { describe, expect, it } from 'vitest';
import { withReached } from './swarm-reached';

const row = (route: string, links: string[] = []) => ({ route, dynamic: false, links, current: false, kind: 'found', examples: [], notFound: null }) as never;

describe('withReached', () => {
  it('adds a page the swarm reached and links the page it came from to it', () => {
    const out = withReached([row('/', ['/pricing']), row('/pricing')], [{ route: '/secret', from: '/pricing' }]);

    expect(out.map((r) => r.route)).toEqual(['/', '/pricing', '/secret']);
    expect(out[1].links).toEqual(['/secret']);
    expect(out[2].examples[0].path).toBe('/secret');
  });

  it('adds a reached page only once', () => {
    const out = withReached([row('/')], [{ route: '/x', from: '/' }, { route: '/x', from: '/' }]);

    expect(out.filter((r) => r.route === '/x')).toHaveLength(1);
  });

  it('leaves the pages alone when nothing was reached', () => {
    const rows = [row('/')];

    expect(withReached(rows, [])).toBe(rows);
  });
});
