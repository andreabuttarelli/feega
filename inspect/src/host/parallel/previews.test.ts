import { describe, expect, it, vi } from 'vitest';
import { PreviewState, type TreePreview } from '../../messages';
import { portAllocator } from './ports';
import { previews } from './previews';

const setup = (start = vi.fn(async (_dir: string, port: number) => ({ url: `http://127.0.0.1:${port}`, stop: vi.fn() }))) => {
  const posted: TreePreview[][] = [];
  const ports = portAllocator({ first: 5400, count: 5, free: async () => true });
  const found = previews({ start, ports, post: (list) => posted.push(list) });

  return { found, start, posted, ports };
};

describe('previews', () => {
  it('starts a server only when first asked and gives each tree its own port', async () => {
    const { found, start } = setup();
    expect(start).not.toHaveBeenCalled();

    const a = await found.ensure('/a');
    const b = await found.ensure('/b');

    expect([a.port, b.port]).toEqual([5400, 5401]);
    expect(a.state).toBe(PreviewState.Ready);
  });

  it('starts once however many views ask at the same time', async () => {
    const { found, start } = setup();
    await Promise.all([found.ensure('/a'), found.ensure('/a')]);

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('reports a refusal and lets a later ask try again', async () => {
    const start = vi.fn().mockResolvedValueOnce({ reason: 'no dev script' }).mockResolvedValue({ url: 'http://127.0.0.1:5400', stop: vi.fn() });
    const { found } = setup(start);

    expect(await found.ensure('/a')).toMatchObject({ state: PreviewState.Failed, reason: 'no dev script' });
    expect((await found.ensure('/a')).state).toBe(PreviewState.Ready);
  });

  it('stops the server and frees the port on release', async () => {
    const stop = vi.fn();
    const { found, ports } = setup(vi.fn(async (_dir: string, port: number) => ({ url: `http://127.0.0.1:${port}`, stop })));
    await found.ensure('/a');
    found.release('/a');

    expect(stop).toHaveBeenCalled();
    expect(ports.of('/a')).toBeNull();
    expect(found.list()).toEqual([]);
  });
});
