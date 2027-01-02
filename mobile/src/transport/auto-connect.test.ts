import { describe, expect, it, vi } from 'vitest';
import { connectOwnComputer, leftComputers, pickComputer, seekComputer } from './auto-connect';
import { OwnerRefused } from './owner-claim';
import { HostKind, type Host } from './relay';

const host = (id: string, over: Partial<Host> = {}): Host => ({ id, name: id, kind: HostKind.Own, online: true, projectId: null, lastSeenAt: '2026-12-29T10:00:00Z', platform: 'darwin', ...over });

const memory = () => {
  const data = new Map<string, string>();

  return { get: async (key: string) => data.get(key) ?? null, set: async (key: string, value: string) => void data.set(key, value) };
};

describe('choosing the computer to connect to', () => {
  it('takes the last used one while it is on, else the most recent one that is on', () => {
    const hosts = [host('a'), host('b', { lastSeenAt: '2026-12-29T11:00:00Z' })];

    expect(pickComputer(hosts, 'a', [])?.id).toBe('a');
    expect(pickComputer(hosts, 'gone', [])?.id).toBe('b');
  });

  it('never takes a Cloud machine, one that is off, or one the person left', () => {
    const hosts = [host('cloud', { kind: HostKind.Cloud }), host('off', { online: false }), host('left')];

    expect(pickComputer(hosts, 'cloud', ['left'])).toBeNull();
  });
});

describe('connecting by itself after sign in', () => {
  const ports = (use: (chosen: Host) => Promise<void>) => ({ hosts: async () => [host('a')], store: memory(), use: vi.fn(use), scanFirst: vi.fn(), still: () => true });

  it('connects the computer that is on', async () => {
    const p = ports(async () => undefined);

    await connectOwnComputer(p);

    expect(p.use).toHaveBeenCalledOnce();
    expect(p.scanFirst).not.toHaveBeenCalled();
  });

  it('shows the code screen once for a computer that wants a scan', async () => {
    const p = ports(async () => Promise.reject(new OwnerRefused('device-required')));

    await connectOwnComputer(p);
    await connectOwnComputer(p);

    expect(p.scanFirst).toHaveBeenCalledOnce();
    expect(await leftComputers(p.store).all()).toEqual(['a']);
  });

  it('connects nothing when the account changed while the computers were listed', async () => {
    let signedIn = true;
    const p = { ...ports(async () => undefined), still: () => signedIn, hosts: async () => ((signedIn = false), [host('a')]) };

    await connectOwnComputer(p);

    expect(p.use).not.toHaveBeenCalled();
  });

  it('says nothing when no computer is on', async () => {
    const p = { ...ports(async () => undefined), hosts: async () => [] };

    await connectOwnComputer(p);

    expect(p.use).not.toHaveBeenCalled();
    expect(p.scanFirst).not.toHaveBeenCalled();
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
