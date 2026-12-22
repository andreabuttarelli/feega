import { describe, expect, it } from 'vitest';
import { PROBE_LARGE, PROBE_SMALL, type Extent } from './board-area';
import { probeFill, type ProbeHost } from './board-probe';

const readyAt = (viewport: Extent, extent: Extent) => ({ type: 'feega:mount:status', status: 'ready', viewport, extent });

function fakeHost(answers: (viewport: Extent) => unknown[]) {
  const sizes: Extent[] = [];
  let hear: (data: unknown) => void = () => undefined;
  let closed = false;
  const ask = (size: Extent) => queueMicrotask(() => answers(size).forEach((data) => hear(data)));
  const host: ProbeHost = {
    open: (_url, size) => (sizes.push(size), ask(size), { resize: (next) => (sizes.push(next), ask(next)), close: () => (closed = true) }),
    listen: (handler) => ((hear = handler), () => undefined)
  };

  return { host, sizes, closed: () => closed };
}

describe('measuring a component in two containers', () => {
  it('says a component that follows the viewport fills it', async () => {
    const { host, sizes, closed } = fakeHost((viewport) => [readyAt(viewport, viewport)]);

    expect(await probeFill('/mount', host)).toEqual({ w: true, h: true });
    expect(sizes).toEqual([PROBE_SMALL, PROBE_LARGE]);
    expect(closed()).toBe(true);
  });

  it('says a component with a size of its own fills nothing', async () => {
    const { host } = fakeHost((viewport) => [readyAt(viewport, { width: 96, height: 36 })]);

    expect(await probeFill('/mount', host)).toEqual({ w: false, h: false });
  });

  it('ignores an answer measured in another container', async () => {
    const stale = readyAt({ width: 1, height: 1 }, { width: 1, height: 1 });
    const { host } = fakeHost((viewport) => [stale, readyAt(viewport, viewport)]);

    expect(await probeFill('/mount', host)).toEqual({ w: true, h: true });
  });

  it('gives up with nothing when the component never answers', async () => {
    const { host, closed } = fakeHost(() => []);

    expect(await probeFill('/mount', host, 20)).toBeNull();
    expect(closed()).toBe(true);
  });
});
