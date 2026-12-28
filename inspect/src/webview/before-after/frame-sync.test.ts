import { expect, it, vi } from 'vitest';
import { BRIDGE_READY, SCROLL_AT, SCROLL_SYNC, SCROLL_TO } from '../../messages';
import { frameSync } from './frame-sync';

const page = (port: number) => ({ src: `http://127.0.0.1:${port}/`, contentWindow: { postMessage: vi.fn() } }) as unknown as HTMLIFrameElement;

const from = (frame: HTMLIFrameElement, data: object) => ({ source: frame.contentWindow, data }) as MessageEvent;

it('keeps both pages at the same height once their bridge is ready', () => {
  const [left, right] = [page(1), page(2)];
  const sync = frameSync({ frames: () => [left, right], scroll: () => 0, moved: () => undefined });

  sync.heard(from(left, { type: BRIDGE_READY }));
  expect(left.contentWindow!.postMessage).toHaveBeenCalledWith({ type: SCROLL_SYNC }, 'http://127.0.0.1:1');

  sync.heard(from(left, { type: SCROLL_AT, ratio: 0.5, y: 300 }));
  expect(right.contentWindow!.postMessage).toHaveBeenCalledWith({ type: SCROLL_TO, y: 300, ratio: 0.5 }, 'http://127.0.0.1:2');
});

it('still follows a project whose plugin reports only the ratio', () => {
  const [left, right] = [page(1), page(2)];
  const sync = frameSync({ frames: () => [left, right], scroll: () => 0, moved: () => undefined });

  sync.heard(from(left, { type: SCROLL_AT, ratio: 0.5 }));

  expect(right.contentWindow!.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: SCROLL_TO, ratio: 0.5 }), 'http://127.0.0.1:2');
});
