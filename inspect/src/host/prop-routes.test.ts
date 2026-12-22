import { describe, expect, it } from 'vitest';
import { propRoutes } from './prop-routes';
import type { SetAsk } from './prop-set';

function rig() {
  const asked: SetAsk[] = [];
  const routes = propRoutes({
    controls: async (file) => ({ ok: true, controls: [{ name: file, kind: 'text' as never, required: false }] }),
    set: async (ask) => (asked.push(ask), { ok: true, set: Object.keys(ask.set ?? {}), removed: ask.remove ?? [] })
  });

  return { routes, asked };
}

describe('the prop routes', () => {
  it('reads the controls of the component in the query', async () => {
    const { routes } = rig();

    expect(await routes['/props/controls'](new URLSearchParams({ component: 'src/A.tsx' }), null)).toMatchObject({ ok: true, controls: [{ name: 'src/A.tsx' }] });
  });

  it('hands a well formed ask to the bridge', async () => {
    const { routes, asked } = rig();

    await routes['/props/set'](new URLSearchParams(), { component: 'a.tsx', usage: 'b.tsx:1:1', set: { x: 1 }, remove: ['y'] });

    expect(asked).toEqual([{ component: 'a.tsx', usage: 'b.tsx:1:1', set: { x: 1 }, remove: ['y'] }]);
  });

  it.each([null, {}, { component: 'a.tsx' }, { usage: 'b.tsx:1:1' }, { component: 1, usage: 2 }])('refuses %j', async (body) => {
    const { routes, asked } = rig();

    expect(await routes['/props/set'](new URLSearchParams(), body)).toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it('drops a remove list that is not text', async () => {
    const { routes, asked } = rig();

    await routes['/props/set'](new URLSearchParams(), { component: 'a.tsx', usage: 'b.tsx:1:1', remove: [1] });

    expect(asked[0].remove).toBeUndefined();
  });
});
