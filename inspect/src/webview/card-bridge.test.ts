import { describe, expect, it, vi } from 'vitest';
import { BRIDGE_READY, INSPECT, INSPECT_RESULT, TRACK, TRACKED } from '../messages';
import { cardBridge, type CardEvent } from './card-bridge';

const ORIGIN = 'http://localhost:5173';

const inspected = { source: { file: 'src/routes/+page.svelte', line: 5, col: 3 }, component: null, html: '<h1 class="title">', rect: { x: 10, y: 20, width: 100, height: 40 }, styles: {}, classes: 'title', rem: 16, viewport: 1280, ownText: true, inlineText: true, elements: 1, name: 'h1', parentWidth: 1280, instances: 1, instanceIndex: 0, usage: { index: 0, count: 1 }, classCount: 1, ancestors: [] };

function setup(timeoutMs = 1000) {
  const win = { postMessage: vi.fn() };
  const stranger = { postMessage: vi.fn() };
  let hear: (event: CardEvent) => void = () => undefined;
  const stop = vi.fn();
  const bridge = cardBridge({ frames: () => [{ card: '/::desktop', win, origin: ORIGIN }], listen: (handler) => ((hear = handler), stop), timeoutMs });

  return { bridge, win, stranger, hear: (event: CardEvent) => hear(event), stop };
}

describe('card bridge', () => {
  it('asks the page in the card what is under the point', async () => {
    const { bridge, win, hear } = setup();

    const asked = bridge.at('/::desktop', { x: 40, y: 30 });
    await vi.waitFor(() => expect(win.postMessage).toHaveBeenCalled());
    const sent = win.postMessage.mock.calls[0];
    hear({ source: win, data: { type: INSPECT_RESULT, id: sent[0].id, result: inspected } });

    expect(sent[0]).toMatchObject({ type: INSPECT, x: 40, y: 30 });
    expect(sent[1]).toBe(ORIGIN);
    expect((await asked)?.source.line).toBe(5);
    expect((await asked)?.tag).toBe('h1');
  });

  it('asks for the instance of a repeated source', async () => {
    const { bridge, win } = setup(20);

    void bridge.find('/::desktop', 'li', 2);
    await vi.waitFor(() => expect(win.postMessage).toHaveBeenCalled());

    expect(win.postMessage.mock.calls[0][0]).toMatchObject({ selector: 'li', index: 2 });
  });

  it('ignores an answer from another window', async () => {
    const { bridge, win, stranger, hear } = setup(20);

    const asked = bridge.at('/::desktop', { x: 1, y: 1 });
    await vi.waitFor(() => expect(win.postMessage).toHaveBeenCalled());
    hear({ source: stranger, data: { type: INSPECT_RESULT, id: win.postMessage.mock.calls[0][0].id, result: inspected } });

    expect(await asked).toBeNull();
  });

  it('answers null when the page does not answer', async () => {
    const { bridge } = setup(10);

    expect(await bridge.at('/::desktop', { x: 1, y: 1 })).toBeNull();
  });

  it('answers null for a card that never gets a live page', async () => {
    const { bridge } = setup(30);

    expect(await bridge.at('/missing::desktop', { x: 1, y: 1 })).toBeNull();
  });

  it('waits for a snapshot card to go live, then asks it', async () => {
    const win = { postMessage: vi.fn() };
    let live = false;
    let hear: (event: CardEvent) => void = () => undefined;
    const bridge = cardBridge({ frames: () => (live ? [{ card: '/::desktop', win, origin: ORIGIN }] : []), listen: (handler) => ((hear = handler), () => undefined), timeoutMs: 1000 });

    const asked = bridge.at('/::desktop', { x: 40, y: 30 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    live = true;
    await new Promise((resolve) => setTimeout(resolve, 150));
    hear({ source: win, data: { type: INSPECT_RESULT, id: win.postMessage.mock.calls[0][0].id, result: inspected } });

    expect((await asked)?.source.line).toBe(5);
  });

  it('asks the page to follow an element and stop following it', () => {
    const { bridge, win } = setup();

    bridge.follow('/::desktop', 'slot', { file: 'a.svelte', line: 2, col: 1 }, 1);
    bridge.follow('/::desktop', 'slot', null, 1);

    expect(win.postMessage.mock.calls[0][0]).toEqual({ type: TRACK, slot: 'slot', source: 'a.svelte:2:1', index: 1 });
    expect(win.postMessage.mock.calls[1][0]).toEqual({ type: TRACK, slot: 'slot', source: null, index: 1 });
  });

  it('follows an element by its selector', () => {
    const { bridge, win } = setup();

    bridge.track('/::desktop', 'agent:lead', { selector: '#title' });

    expect(win.postMessage.mock.calls[0][0]).toEqual({ type: TRACK, slot: 'agent:lead', selector: '#title' });
  });

  it('follows what it still follows again in a page that reloaded', async () => {
    const { bridge, win, hear } = setup();
    bridge.track('/::desktop', 'kept', { source: 'a.svelte:2:1', index: 0 });
    bridge.track('/::desktop', 'left', { source: 'a.svelte:3:1', index: 0 });
    bridge.track('/::desktop', 'left', null);
    win.postMessage.mockClear();

    hear({ source: win, data: { type: BRIDGE_READY } });

    await vi.waitFor(() => expect(win.postMessage.mock.calls.map(([sent]) => sent.slot)).toEqual(['kept']));
  });

  it('tells which card an element moved in', () => {
    const { bridge, win, hear } = setup();
    const moved = vi.fn();
    bridge.onmoved(moved);

    hear({ source: win, data: { type: TRACKED, slot: 'slot', rect: { x: 1, y: 2, width: 3, height: 4 } } });

    expect(moved).toHaveBeenCalledWith('/::desktop', 'slot', { x: 1, y: 2, width: 3, height: 4 });
  });

  it('stops listening when closed', () => {
    const { bridge, stop } = setup();

    bridge.close();

    expect(stop).toHaveBeenCalled();
  });
});
