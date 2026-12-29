import { describe, expect, it, vi } from 'vitest';

const saved = new Map<string, string>();

vi.mock('../persisted', () => ({ persisted: { get: async (key: string) => saved.get(key) ?? null, set: async (key: string, value: string) => void saved.set(key, value) } }));

const { hold, heldNow, sendHeld, sentAs } = await import('./held-first');

const message = { text: 'bigger title', mid: 'm1', at: 1 };

describe('a first message waiting for the computer', () => {
  it('stays on the phone, and a second one joins it', async () => {
    await hold('shop', message);
    await hold('shop', { text: 'and blue', mid: 'm2', at: 2 });

    expect(heldNow().shop).toMatchObject({ text: 'bigger title\n\nand blue', mid: 'm1' });
    expect([...saved.values()][0]).toContain('and blue');
  });

  it('leaves once, however often it is asked to', async () => {
    const start = vi.fn(async () => 'h|1');
    await Promise.all([sendHeld(start), sendHeld(start)]);

    expect(start).toHaveBeenCalledTimes(1);
    expect(heldNow().shop).toBeUndefined();
    expect(sentAs('shop')).toBe('h|1');
  });

  it('stays when it could not be delivered', async () => {
    await hold('blog', message);
    await sendHeld(async () => Promise.reject(new Error('off')));

    expect(heldNow().blog).toMatchObject({ text: 'bigger title' });
  });
});
