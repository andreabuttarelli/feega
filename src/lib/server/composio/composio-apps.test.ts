import { describe, expect, it } from 'vitest';
import { composioApps } from './composio-apps';

function world(tags: string[] | undefined, toolkit = 'zorblax') {
  const executed: string[] = [];
  const fetcher = (async (url: string) => {
    if (url.includes('/execute/')) {
      executed.push(url);

      return Response.json({ successful: true, data: { seen: 1 } });
    }

    return Response.json({ slug: 'ZORBLAX_THING', toolkit: { slug: toolkit }, tags });
  }) as typeof fetch;

  return { apps: composioApps({ apiKey: 'k', fetcher }), executed };
}

describe('a tool run that may only read', () => {
  it('runs one marked as reading', async () => {
    const w = world(['readOnlyHint', 'openWorldHint']);

    await expect(w.apps.read('org', 'ZORBLAX_THING', {}, ['zorblax'])).resolves.toEqual({ seen: 1 });
  });

  it.each([
    ['without a marking', undefined],
    ['with no hint at all', []],
    ['that sends or creates', ['createHint']],
    ['that changes', ['updateHint']],
    ['that deletes', ['destructiveHint']],
    ['marked as reading and as changing', ['readOnlyHint', 'updateHint']]
  ])('refuses one %s', async (_what, tags) => {
    const w = world(tags);

    await expect(w.apps.read('org', 'ZORBLAX_THING', {}, ['zorblax'])).rejects.toThrow(/ask in chat/);
    expect(w.executed).toEqual([]);
  });

  it('refuses a tool of an app the project does not follow', async () => {
    const w = world(['readOnlyHint'], 'quux');

    await expect(w.apps.read('org', 'ZORBLAX_THING', {}, ['zorblax'])).rejects.toThrow(/not followed/);
  });
});

describe('a search for a machine', () => {
  it('covers only the followed apps that are still connected', async () => {
    const asked: string[] = [];
    const fetcher = (async (url: string) => (asked.push(url), Response.json({ items: url.includes('connected_accounts') ? [{ toolkit: { slug: 'zorblax' } }, { toolkit: { slug: 'quux' } }] : [] }))) as unknown as typeof fetch;

    await composioApps({ apiKey: 'k', fetcher }).search('org', 'list', ['zorblax', 'gone']);

    expect(new URL(asked[1]).searchParams.get('toolkit_slug')).toBe('zorblax');
  });
});
