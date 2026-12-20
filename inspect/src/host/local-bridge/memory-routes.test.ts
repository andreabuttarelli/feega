import { describe, expect, it } from 'vitest';
import { OpKind } from '../../memory/memory-ops';
import { Scope } from '../../memory/memory-log';
import { Outcome, type MemoryAsk } from '../memory/memory-host';
import { memoryRoutes, type MemoryState } from './memory-routes';

function rig() {
  const asked: MemoryAsk[] = [];
  const state: MemoryState = {
    write: async (ask) => (asked.push(ask), { outcome: Outcome.Applied, note: 'Saved.' }),
    list: async () => ({ file: '.feega/MEMORY.md', notes: ['a'] })
  };

  return { asked, routes: memoryRoutes(state) };
}

const none = new URLSearchParams();

describe('/memory/write', () => {
  it('turns a remember call into a write for the chat', async () => {
    const t = rig();

    const out = await t.routes['/memory/write'](none, { chat: 'c1', scope: 'shared', action: 'remember', text: 'ships on Fridays' });

    expect(out).toEqual({ outcome: Outcome.Applied, note: 'Saved.' });
    expect(t.asked).toEqual([{ chat: 'c1', scope: Scope.Shared, op: { kind: OpKind.Remember, text: 'ships on Fridays' } }]);
  });

  it('carries match and text for an update and match alone for a forget', async () => {
    const t = rig();

    await t.routes['/memory/write'](none, { chat: 'c1', scope: 'agent', action: 'update', match: 'fridays', text: 'thursdays' });
    await t.routes['/memory/write'](none, { chat: 'c1', scope: 'agent', action: 'forget', match: 'thursdays' });

    expect(t.asked.map((ask) => ask.op)).toEqual([{ kind: OpKind.Update, match: 'fridays', text: 'thursdays' }, { kind: OpKind.Forget, match: 'thursdays' }]);
  });

  it.each([
    [{ scope: 'shared', action: 'remember', text: 'x' }],
    [{ chat: 'c1', scope: 'nowhere', action: 'remember', text: 'x' }],
    [{ chat: 'c1', scope: 'shared', action: 'shout', text: 'x' }],
    [{ chat: 'c1', scope: 'shared', action: 'remember' }],
    [{ chat: 'c1', scope: 'shared', action: 'update', text: 'x' }],
    [{ chat: 'c1', scope: 'shared', action: 'forget' }]
  ])('refuses a call that is missing something: %j', async (body) => {
    const t = rig();

    const out = await t.routes['/memory/write'](none, body);

    expect(out).toMatchObject({ outcome: Outcome.Refused });
    expect(t.asked).toEqual([]);
  });
});

describe('/memory/list', () => {
  it('lists the notes of a scope for a chat', async () => {
    const t = rig();

    expect(await t.routes['/memory/list'](new URLSearchParams({ chat: 'c1', scope: 'shared' }), null)).toEqual({ file: '.feega/MEMORY.md', notes: ['a'] });
  });

  it('refuses a list without a chat or with a bad scope', async () => {
    const t = rig();

    expect(await t.routes['/memory/list'](new URLSearchParams({ scope: 'shared' }), null)).toHaveProperty('error');
    expect(await t.routes['/memory/list'](new URLSearchParams({ chat: 'c1', scope: 'x' }), null)).toHaveProperty('error');
  });
});
