import { describe, expect, it } from 'vitest';
import { DriftKind, LinkAction, type LinkAsk, type Linked } from './agent-loop/unlinked';
import { driftRoutes } from './drift-routes';

function rig(reply: Linked = { ok: true, changed: 2 }) {
  const asked: LinkAsk[] = [];

  return { routes: driftRoutes({ apply: async (ask) => (asked.push(ask), reply) }), asked };
}

const none = new URLSearchParams();

describe('the design link route', () => {
  it('hands the ask to the editor and answers how many it changed', async () => {
    const { routes, asked } = rig();

    const out = await routes['/design/link'](none, { kind: 'text', token: 'text-lg', file: 'src/a.css', line: 3, action: 'except' });

    expect(asked).toEqual([{ kind: DriftKind.Text, token: 'text-lg', file: 'src/a.css', line: 3, action: LinkAction.Except }]);
    expect(out).toEqual({ ok: true, changed: 2 });
  });

  it('links colours by default', async () => {
    const { routes, asked } = rig();

    await routes['/design/link'](none, {});

    expect(asked).toEqual([{ kind: DriftKind.Colour, token: undefined, file: undefined, line: undefined, action: LinkAction.Link }]);
  });

  it('answers the reason the editor refused as an error', async () => {
    const { routes } = rig({ ok: false, reason: 'no unlinked colour matches' });

    expect(await routes['/design/link'](none, {})).toEqual({ error: 'no unlinked colour matches' });
  });

  it('refuses an action it does not know without asking the editor', async () => {
    const { routes, asked } = rig();

    const out = (await routes['/design/link'](none, { action: 'delete' })) as { error: string };

    expect(out.error).toContain('link or except');
    expect(asked).toEqual([]);
  });
});
