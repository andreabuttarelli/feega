import { describe, expect, it, vi } from 'vitest';
import { OWNER_KEY, restoreSaved, type RestorePorts } from './restore';

type Saved = { id: string; lan?: true; project?: true };

const rig = ({ saved = [] as Saved[], owner = null as string | null, off = [] as string[], bootUser = 'ada' as string | null, live = true, killed = false } = {}) => {
  const log: string[] = [];
  const values = new Map(owner ? [[OWNER_KEY, owner]] : []);
  const ports: RestorePorts<Saved> = {
    bootUser,
    live,
    store: { get: async (key) => values.get(key) ?? null, set: async (key, value) => void values.set(key, value) },
    saved: async () => saved,
    discard: async (gone) => {
      log.push(`discard ${gone.map((one) => one.id)}`);
      if (killed) {
        throw new Error('killed');
      }
    },
    isLan: (one) => Boolean(one.lan),
    isProject: (one) => Boolean(one.project),
    hold: async (one) => void log.push(`hold ${one.id}`),
    reach: async (one) => {
      log.push(`reach ${one.id}`);
      if (off.includes(one.id)) {
        throw new Error('off');
      }
    },
    retry: (one) => void log.push(`retry ${one.id}`)
  };

  return { ports, log, values };
};

describe('the saved computers of an account at start', () => {
  it('shows every saved copy before reaching any computer, and keeps trying the one that is off', async () => {
    const { ports, log } = rig({ saved: [{ id: 'mac' }, { id: 'cloud', project: true }, { id: 'lan', lan: true }], off: ['mac'] });

    expect(await restoreSaved('ada', ports)).toBe(false);
    expect(log).toEqual(['hold mac', 'hold cloud', 'reach mac', 'retry mac']);
  });

  it('says a computer was reached', async () => {
    const { ports } = rig({ saved: [{ id: 'mac' }] });

    expect(await restoreSaved('ada', ports)).toBe(true);
  });

  it('throws away the copies of another account before showing anything', async () => {
    const { ports, log, values } = rig({ saved: [{ id: 'mac' }, { id: 'lan', lan: true }], owner: 'bo' });

    await restoreSaved('ada', ports);

    expect(log).toEqual(['discard mac']);
    expect(values.get(OWNER_KEY)).toBe('ada');
  });

  it('does not take the new owner until the copies are gone', async () => {
    const { ports, values } = rig({ saved: [{ id: 'mac' }], owner: 'bo', killed: true });

    await expect(restoreSaved('ada', ports)).rejects.toThrow('killed');

    expect(values.get(OWNER_KEY)).toBe('bo');
  });

  it('gives a copy with no owner to the session saved on the phone at this start', async () => {
    const { ports, log } = rig({ saved: [{ id: 'mac' }], bootUser: 'ada' });

    await restoreSaved('ada', ports);

    expect(log[0]).toBe('hold mac');
  });

  it('throws away a copy with no owner when no session was saved', async () => {
    const { ports, log } = rig({ saved: [{ id: 'mac' }], bootUser: null });

    await restoreSaved('ada', ports);

    expect(log).toEqual(['discard mac']);
  });

  it('only shows the copies while the session is expired', async () => {
    const { ports, log } = rig({ saved: [{ id: 'mac' }], live: false });

    expect(await restoreSaved('ada', ports)).toBe(false);
    expect(log).toEqual(['hold mac']);
  });
});
