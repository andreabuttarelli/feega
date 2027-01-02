import { describe, expect, it, vi } from 'vitest';
import { Computer, computersOn, connectOwnComputer, leftComputers, seekComputer } from './auto-connect';
import { OwnerRefused } from './owner-claim';
import { HostKind, type Host } from './relay';

const host = (id: string, over: Partial<Host> = {}): Host => ({ id, name: id, kind: HostKind.Own, online: true, projectId: null, lastSeenAt: '2026-12-29T10:00:00Z', platform: 'darwin', ...over });

const memory = () => {
  const data = new Map<string, string>();

  return { get: async (key: string) => data.get(key) ?? null, set: async (key: string, value: string) => void data.set(key, value) };
};

describe('choosing the computers to try', () => {
  it('takes the last used one first, then the most recent ones that are on', () => {
    const hosts = [host('a'), host('b', { lastSeenAt: '2026-12-29T11:00:00Z' }), host('c', { lastSeenAt: '2026-12-29T09:00:00Z' })];

    expect(computersOn(hosts, 'a').map((each) => each.id)).toEqual(['a', 'b', 'c']);
    expect(computersOn(hosts, 'gone').map((each) => each.id)).toEqual(['b', 'a', 'c']);
  });

  it('never takes a Cloud machine or one that is off', () => {
    expect(computersOn([host('cloud', { kind: HostKind.Cloud }), host('off', { online: false })], 'cloud')).toEqual([]);
  });
});

describe('connecting by itself after sign in', () => {
  const ports = (use: (chosen: Host) => Promise<void>, listed: Host[] = [host('a')]) => ({ hosts: async () => listed, store: memory(), use: vi.fn(use), scanFirst: vi.fn(), still: () => true, refused: new Map<string, string>() });
  const needsScan = async () => Promise.reject(new OwnerRefused('device-required'));

  it('connects the computer that is on', async () => {
    const p = ports(async () => undefined);

    expect(await connectOwnComputer(p)).toMatchObject({ state: Computer.Found });
    expect(p.use).toHaveBeenCalledOnce();
    expect(p.scanFirst).not.toHaveBeenCalled();
  });

  it('tries the next computer when one does not answer', async () => {
    const p = ports(async (chosen) => (chosen.id === 'a' ? Promise.reject(new Error('timeout')) : undefined), [host('a', { lastSeenAt: '2026-12-29T11:00:00Z' }), host('b')]);

    expect(await connectOwnComputer(p)).toMatchObject({ state: Computer.Found });
    expect(p.use.mock.calls.map(([chosen]) => chosen.id)).toEqual(['a', 'b']);
  });

  it('says which computer did not answer', async () => {
    const p = ports(async () => Promise.reject(new Error('timeout')), [host('a', { name: 'MacBook' })]);

    expect(await connectOwnComputer(p)).toEqual({ state: Computer.Silent, name: 'MacBook', why: '' });
  });

  it('shows the code screen once for a computer that wants a scan, and keeps why', async () => {
    const p = ports(needsScan);

    await connectOwnComputer(p);
    const again = await connectOwnComputer(p);

    expect(p.scanFirst).toHaveBeenCalledOnce();
    expect(p.use).toHaveBeenCalledOnce();
    expect(again).toMatchObject({ state: Computer.Silent, name: 'a' });
    expect(again?.why).not.toBe('');
  });

  it('tries a computer that wanted a scan again once it is forgotten, as on a new start', async () => {
    const p = ports(needsScan);

    await connectOwnComputer(p);
    p.refused.clear();
    await connectOwnComputer(p);

    expect(p.use).toHaveBeenCalledTimes(2);
    expect(await leftComputers(p.store).all()).toEqual([]);
  });

  it('does not ask for a scan while another computer connects', async () => {
    const p = ports(async (chosen) => (chosen.id === 'a' ? needsScan() : undefined), [host('a', { lastSeenAt: '2026-12-29T11:00:00Z' }), host('b')]);

    await connectOwnComputer(p);

    expect(p.scanFirst).not.toHaveBeenCalled();
  });

  it('keeps a computer the person removed out', async () => {
    const p = ports(async () => undefined);
    await leftComputers(p.store).add('a');

    expect(await connectOwnComputer(p)).toMatchObject({ state: Computer.None });
    expect(p.use).not.toHaveBeenCalled();
  });

  it('connects nothing when the account changed while the computers were listed', async () => {
    let signedIn = true;
    const p = { ...ports(async () => undefined), still: () => signedIn, hosts: async () => ((signedIn = false), [host('a')]) };

    await connectOwnComputer(p);

    expect(p.use).not.toHaveBeenCalled();
  });

  it('tells a computer that is off from no computer, and from a list it could not read', async () => {
    const off = ports(async () => undefined, [host('a', { online: false, name: 'MacBook' })]);
    const none = ports(async () => undefined, []);
    const unread = { ...ports(async () => undefined), hosts: async (): Promise<Host[]> => Promise.reject(new Error('offline')) };

    expect(await connectOwnComputer(off)).toEqual({ state: Computer.Off, name: 'MacBook', why: '' });
    expect(await connectOwnComputer(none)).toMatchObject({ state: Computer.None });
    expect(await connectOwnComputer(unread)).toMatchObject({ state: Computer.Unlisted });
    expect(off.use).not.toHaveBeenCalled();
  });
});

describe('looking for the computer while the app is in front', () => {
  const looking = async (join: () => Promise<boolean>, looks: number) => {
    const naps: number[] = [];
    await seekComputer({ join, sleep: async (ms) => void naps.push(ms), stopped: () => naps.length === looks });

    return naps;
  };

  it('asks every 5 seconds for a minute, then every 30, through failures', async () => {
    let calls = 0;

    const naps = await looking(async () => (++calls === 1 ? Promise.reject(new Error('offline')) : false), 15);

    expect(calls).toBe(15);
    expect(naps).toEqual([...Array(12).fill(5_000), 30_000, 30_000, 30_000]);
  });

  it('starts the quick minute again once a computer was there', async () => {
    let calls = 0;

    const naps = await looking(async () => ++calls === 14, 16);

    expect(naps.slice(12)).toEqual([30_000, 5_000, 5_000, 5_000]);
  });

  it('asks nothing when stopped, as when the app goes to the back', async () => {
    const join = vi.fn(async () => false);

    await seekComputer({ join, sleep: async () => undefined, stopped: () => true });

    expect(join).not.toHaveBeenCalled();
  });
});
