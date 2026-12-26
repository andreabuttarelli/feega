import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { HomeBridge } from '../../../inspect/src/webview/home/home-bridge';

const SOURCE = readFileSync(new URL('../src/bridge.js', import.meta.url), 'utf8');

const page = (label = 'home-1') => {
  const handlers: ((heard: { payload: unknown }) => void)[] = [];
  const events = new Map<string, (payload: unknown) => void>();
  const window = {
    feegaDesktop: undefined as { home: HomeBridge } | undefined,
    top: null as unknown,
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label } },
      transformCallback: (handle: (heard: { payload: unknown }) => void) => handlers.push(handle) - 1,
      invoke: async (command: string, args: { event: string; handler: number; method: string }) => {
        command === 'plugin:event|listen' && events.set(args.event, (payload) => handlers[args.handler]({ payload }));

        return command === 'home_call' && args.method === 'state' ? { documents: '/docs' } : undefined;
      }
    }
  };
  window.top = window;
  new Function('window', 'sessionStorage', SOURCE)(window, { getItem: () => null, setItem: () => undefined });

  return { home: window.feegaDesktop!.home, emit: (event: string) => events.get(event)?.(null) };
};

describe('a new product asked before the home screen is listening', () => {
  it('is handed over once it listens, after the state it reads, and only once', async () => {
    const { home, emit } = page();
    emit('home:product');
    const heard: string[] = [];
    home.onState((view) => void heard.push(view.documents));
    home.onProduct(() => void heard.push('product'));
    home.onProduct(() => void heard.push('again'));
    await new Promise((done) => setTimeout(done, 5));

    expect(heard).toEqual(['/docs', 'product']);
  });
});

describe('an editor window before anything arrived', () => {
  it('is the home screen only when it is not a project', () => {
    expect(page('home-1').home.landing()).toEqual({ coming: false, arrival: null });
    expect(page('project-2').home.landing()).toEqual({ coming: true, arrival: null });
  });
});
