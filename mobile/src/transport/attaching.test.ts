import { describe, expect, it } from 'vitest';
import { Attaching } from './attaching';

const MOST_OPENS = 12;

const fakeHost = () => {
  const closers: (() => void)[] = [];
  const host = {
    open: true,
    close: () => {
      if (!host.open) {
        return;
      }
      host.open = false;
      closers.forEach((handle) => handle());
    },
    closed: (handle: () => void) => void closers.push(handle)
  };

  return host;
};

const settle = async () => {
  for (let turns = 0; turns < 50; turns += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const rig = ({ dropsAtOnce = false } = {}) => {
  const hosts: ReturnType<typeof fakeHost>[] = [];
  const lost: unknown[] = [];
  const pauses: number[] = [];
  const attaching = new Attaching<{ computer: string }, ReturnType<typeof fakeHost>, number>(() => ({
    id: (connection) => connection.computer,
    open: async () => {
      if (hosts.length >= MOST_OPENS) {
        return new Promise<never>(() => undefined);
      }
      await new Promise((resolve) => setImmediate(resolve));
      const host = fakeHost();
      hosts.push(host);

      return { host, show: () => (dropsAtOnce && setImmediate(host.close), hosts.length) };
    },
    lost: (_connection, host) => void lost.push(host),
    retries: () => true,
    stopped: () => false,
    sleep: () => async (ms) => void pauses.push(ms),
    wake: () => undefined,
    onState: () => undefined,
    now: () => 0
  }));

  return { attaching, hosts, lost, pauses };
};

const mac = { computer: 'mac' };

describe('attaching to a computer', () => {
  it('opens one link for two uses at once', async () => {
    const { attaching, hosts, lost } = rig();

    await Promise.all([attaching.use(mac), attaching.use(mac)]);
    await settle();

    expect(hosts).toHaveLength(1);
    expect(lost).toEqual([]);
  });

  it('replaces a live link without starting to reconnect', async () => {
    const { attaching, hosts, lost } = rig();

    await attaching.use(mac);
    await attaching.use(mac);
    await settle();

    expect(hosts.map((host) => host.open)).toEqual([false, true]);
    expect(lost).toEqual([]);
  });

  it('waits longer each time for a link that drops as soon as it opens', async () => {
    const { attaching, pauses } = rig({ dropsAtOnce: true });

    await attaching.use(mac);
    await settle();

    expect(pauses.slice(0, 5)).toEqual([1000, 2000, 4000, 5000, 5000]);
  });
});
