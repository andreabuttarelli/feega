import { describe, expect, it, vi } from 'vitest';
import { Reach } from '../account';
import { Home, type ProjectRow } from '../projects';
import { Call, Engine, SUPPORTED, answerHome, bridgeScript, homeViewOf, replyScript, requestOf, type HomePorts } from './bridge';

const row = (id: string, where: Home): ProjectRow => ({ id, name: `n-${id}`, framework: null, activity: '1h', at: 1000, by: null, where, live: false });

const ports = (): HomePorts => ({
  view: () => homeViewOf([row('a', Home.Computer)], { reach: Reach.Offline } as never, null),
  openProject: vi.fn(async () => ({ ok: true as const })),
  signIn: vi.fn(),
  openCloud: vi.fn(),
  openSettings: vi.fn(),
  chooseEngine: vi.fn()
});

describe('mobile home bridge', () => {
  it('lists real projects as recents and cloud ones as cloud', () => {
    const view = homeViewOf([row('a', Home.Computer), row('b', Home.Cloud)], { reach: Reach.Offline } as never, null);

    expect(view.recents.map((r) => r.dir)).toEqual(['a', 'b']);
    expect(view.recents.map((r) => r.at)).toEqual([1000, 1000]);
    expect(view.cloud).toEqual([{ id: 'b', name: 'n-b', cloneUrl: null }]);
    expect(view.email).toBeNull();
  });

  it('shows the account email when signed in', () => {
    const account = { reach: Reach.Ok, account: { name: 'A', email: 'a@x.co', org: '', orgId: '', role: '' } } as never;

    expect(homeViewOf([], account, null).email).toBe('a@x.co');
  });

  it('opens a project by its id through the app', async () => {
    const p = ports();

    await answerHome({ id: 1, call: Call.Open, args: ['a'] }, p);

    expect(p.openProject).toHaveBeenCalledWith('a');
  });

  it('answers nothing to an action a tablet cannot do', async () => {
    expect(await answerHome({ id: 2, call: 'pickFolder', args: [] }, ports())).toBeUndefined();
  });

  it('defines no pick folder, update check or agent sign in in the page', () => {
    const script = bridgeScript();

    for (const absent of ['pickFolder', 'checkUpdates', 'signInAgent']) {
      expect(script).not.toContain(absent);
    }
    expect(SUPPORTED).not.toContain('pickFolder');
  });

  it('only trusts well formed requests', () => {
    expect(requestOf('{"feegaHome":true,"id":3,"call":"state","args":[]}')).toEqual({ id: 3, call: 'state', args: [] });
    expect(requestOf('{"id":3,"call":"state","args":[]}')).toBeNull();
    expect(requestOf('nope')).toBeNull();
  });

  it('replies to the page by request id', () => {
    expect(replyScript(7, { ok: true })).toContain('__feegaHomeReply(7,{"ok":true})');
  });

  it('offers the two engines when none is attached', () => {
    const view = homeViewOf([], { reach: Reach.Offline } as never, null);

    expect(view.agent).toBeNull();
    expect(view.agents.map((a) => a.label)).toEqual(['Use your device', 'Start in Cloud']);
  });

  it('offers no choice once an engine is attached', () => {
    const view = homeViewOf([], { reach: Reach.Offline } as never, Engine.Device);

    expect(view.agent).toBe(Engine.Device);
    expect(view.agents).toEqual([]);
  });

  it('passes the chosen engine to the app', async () => {
    const p = ports();

    await answerHome({ id: 4, call: Call.ChooseAgent, args: [Engine.Cloud] }, p);

    expect(p.chooseEngine).toHaveBeenCalledWith(Engine.Cloud);
  });
});
