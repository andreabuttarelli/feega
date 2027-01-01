import { describe, expect, it, vi } from 'vitest';

const saved = new Map<string, string>();

vi.mock('../persisted', () => ({ persisted: { get: async (key: string) => saved.get(key) ?? null, set: async (key: string, value: string) => void saved.set(key, value) } }));

const { hold, heldNow, releaseHeld, sendHeld, sentAs } = await import('./held-first');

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

  it('keeps what is written while the first message is on its way', async () => {
    let arrive = (_chat: string) => undefined as void;
    await hold('late', { text: 'first', mid: 'l1', at: 1 });
    const going = sendHeld((project) => (project === 'late' ? new Promise<string>((done) => (arrive = done)) : Promise.reject(new Error('off'))));
    await new Promise((done) => setTimeout(done));
    await hold('late', { text: 'second', mid: 'l2', at: 2 });
    arrive('chat');
    await going;

    expect(heldNow().late).toMatchObject({ text: 'second', mid: 'l2' });
  });

  it('is handed over once, and never while it is leaving', async () => {
    await hold('moved', message);
    const released = await Promise.all([releaseHeld('moved'), releaseHeld('moved')]);

    expect(released).toEqual([message, null]);
    expect(heldNow().moved).toBeUndefined();

    let arrive = (_chat: string) => undefined as void;
    await hold('leaving', message);
    const going = sendHeld((project) => (project === 'leaving' ? new Promise<string>((done) => (arrive = done)) : Promise.reject(new Error('off'))));
    await new Promise((done) => setTimeout(done));

    expect(await releaseHeld('leaving')).toBeNull();
    arrive('h|9');
    await going;
  });
});
