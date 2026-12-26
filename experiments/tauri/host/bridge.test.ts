import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { HomeBridge } from '../../../inspect/src/webview/home/home-bridge';

const SOURCE = readFileSync(new URL('../src/bridge.js', import.meta.url), 'utf8');

const page = () => {
  const handlers: ((heard: { payload: unknown }) => void)[] = [];
  const events = new Map<string, (payload: unknown) => void>();
  const window = {
    feegaDesktop: undefined as { home: HomeBridge } | undefined,
    top: null as unknown,
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label: 'home-1' } },
      transformCallback: (handle: (heard: { payload: unknown }) => void) => handlers.push(handle) - 1,
      invoke: async (command: string, args: { event: string; handler: number }) => {
        command === 'plugin:event|listen' && events.set(args.event, (payload) => handlers[args.handler]({ payload }));
      }
    }
  };
  window.top = window;
  new Function('window', 'sessionStorage', SOURCE)(window, { getItem: () => null, setItem: () => undefined });

  return { home: window.feegaDesktop!.home, emit: (event: string) => events.get(event)?.(null) };
};

describe('a new product asked before the home screen is listening', () => {
  it('is handed over when it starts to, and only once', () => {
    const { home, emit } = page();
    emit('home:product');
    const first = vi.fn();
    const second = vi.fn();
    home.onProduct(first);
    home.onProduct(second);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });
});
