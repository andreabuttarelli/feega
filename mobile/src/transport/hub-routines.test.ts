import { describe, expect, it, vi } from 'vitest';
import { Hub } from './hub';
import type { Thread, Transport } from './types';

const computer = (project: string, over: Partial<Transport> = {}) => {
  const fake = {
    listThreads: vi.fn(async () => [{ id: 'c1', project, title: 'Hero', updatedAt: 1 } as Thread]),
    routines: vi.fn(async () => [{ id: `${project}-daily` }]),
    setRoutine: vi.fn(async () => []),
    ...over
  };

  return fake as unknown as Transport & typeof fake;
};

const two = () => {
  const a = computer('alpha');
  const b = computer('beta');

  return { a, b, hub: new Hub([{ id: 'mac', label: 'Mac', transport: a }, { id: 'pc', label: 'PC', transport: b }]) };
};

describe('routines of a chat that is not saved yet', () => {
  it('are the ones of its project', async () => {
    const { a, b, hub } = two();

    expect(await hub.routines('new', 'beta')).toEqual([{ id: 'beta-daily' }]);
    await hub.setRoutine('new', 'beta-daily', false, 'beta');

    expect(b.setRoutine).toHaveBeenCalledOnce();
    expect(a.routines).not.toHaveBeenCalled();
    expect(a.setRoutine).not.toHaveBeenCalled();
  });

  it('are none, and cannot be switched, when no computer has the project open', async () => {
    const { a, b, hub } = two();

    expect(await hub.routines('new', 'gamma')).toEqual([]);
    await expect(hub.setRoutine('new', 'daily', false, 'gamma')).rejects.toThrow('Open this project');
    expect(a.setRoutine).not.toHaveBeenCalled();
    expect(b.setRoutine).not.toHaveBeenCalled();
  });

  it('of a project that is only listed away are not taken from the open one', async () => {
    const { a, hub } = two();

    expect(await hub.routines('mac|away:x:c9', 'gamma')).toEqual([]);
    expect(a.routines).not.toHaveBeenCalled();
  });

  it('come from the Cloud project of that name', async () => {
    const a = computer('alpha');
    const cloud = computer('');
    const hub = new Hub([{ id: 'mac', label: 'Mac', transport: a }, { id: 'vm', label: 'beta', project: 'beta', scoped: true, transport: cloud }]);

    await hub.routines('new', 'beta');

    expect(cloud.routines).toHaveBeenCalledOnce();
    expect(a.routines).not.toHaveBeenCalled();
  });
});
