import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { HomeBridge } from '../../../inspect/src/webview/home/home-bridge';
import type { PlaceBridge } from '../../../inspect/src/webview/host';

const SOURCE = readFileSync(new URL('../src/bridge.js', import.meta.url), 'utf8');

type Shell = { home: HomeBridge; place: PlaceBridge; immersive: (on: boolean) => void; pathOf: (file: { name: string; size: number; lastModified: number }) => string | undefined; opensFolder: (file: { name: string; size: number; lastModified: number }) => boolean };
type Dropped = { name: string; size: number; modified: number; path: string; folder?: boolean };

const page = (label = 'home-1', kept = new Map<string, string>()) => {
  const handlers: ((heard: { payload: unknown }) => void)[] = [];
  const events = new Map<string, (payload: unknown) => void>();
  const sent: [string, unknown][] = [];
  let listening = 0;
  const window = {
    feegaDesktop: undefined as Shell | undefined,
    feegaDropped: undefined as ((files: Dropped[]) => void) | undefined,
    top: null as unknown,
    addEventListener: () => undefined,
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label }, currentWebview: { label } },
      transformCallback: (handle: (heard: { payload: unknown }) => void) => handlers.push(handle) - 1,
      invoke: async (command: string, args: { event: string; handler: number; method: string; eventId?: number }) => {
        sent.push([command, args]);
        if (command === 'plugin:event|listen') {
          events.set(args.event, (payload) => handlers[args.handler]({ payload }));
          listening += 1;

          return listening;
        }
        if (command === 'plugin:event|unlisten') {
          events.delete(args.event);

          return;
        }

        return command === 'home_call' && args.method === 'state' ? { documents: '/docs' } : undefined;
      }
    }
  };
  window.top = window;
  new Function('window', 'sessionStorage', SOURCE)(window, { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });

  return { home: window.feegaDesktop!.home, shell: window.feegaDesktop!, drop: (files: Dropped[]) => window.feegaDropped!(files), sent, emit: (event: string, payload: unknown = null) => events.get(event)?.(payload) };
};

describe('a place listener that is removed', () => {
  it('stops hearing carried drafts and tells the app', async () => {
    const { shell, emit, sent } = page();
    const heard: unknown[] = [];
    const stop = shell.place.on((draft) => heard.push(draft));
    emit('desk:place', { text: 'one' });
    stop();
    emit('desk:place', { text: 'two' });
    await new Promise((done) => setTimeout(done, 5));

    expect(heard).toEqual([{ text: 'one' }]);
    expect(sent).toContainEqual(['plugin:event|unlisten', expect.objectContaining({ event: 'desk:place', eventId: expect.any(Number) })]);
  });

  it('lets the editor remove its listeners', () => {
    const capability = JSON.parse(readFileSync(new URL('../src/editor-capability.json', import.meta.url), 'utf8')) as { permissions: string[] };

    expect(capability.permissions).toContain('core:event:allow-unlisten');
  });
});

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

describe('an arrival sent before the editor is listening', () => {
  it('is handed over once it listens', () => {
    const { home, emit } = page('project-1');
    emit('home:arrival', { dir: '/shop' });
    const heard: unknown[] = [];
    home.onArrival((arrival) => void heard.push(arrival));
    emit('home:arrival', { dir: '/blog' });

    expect(heard).toEqual([{ dir: '/shop' }, { dir: '/blog' }]);
  });

  it('is asked for again after a reload, never shown from an old copy', () => {
    const kept = new Map<string, string>();
    page('home-1', kept).emit('home:arrival', { dir: '/shop', work: { draft: 'old' } });

    expect(page('home-1', kept).home.landing()).toEqual({ coming: true, arrival: null });
  });
});

describe('a file dropped on the window', () => {
  const shot = { name: 'caf\u0065\u0301.png', size: 12, modified: 5000, path: '/pics/cafe.png' };
  const file = { name: 'caf\u00e9.png', size: 12, lastModified: 5000 };

  it('has the path it was dropped from', () => {
    const { shell, drop } = page('project-1');
    drop([shot]);

    expect(shell.pathOf(file)).toBe('/pics/cafe.png');
  });

  it('gives no path to a file that was not dropped', () => {
    const { shell, drop } = page('project-1');

    expect(shell.pathOf(file)).toBeUndefined();

    drop([shot]);

    expect(shell.pathOf({ ...file, size: 13 })).toBeUndefined();
    expect(shell.pathOf({ ...file, lastModified: 90_000 })).toBeUndefined();
    expect(shell.pathOf({ ...file, name: 'other.png' })).toBeUndefined();
  });

  it('is known as a folder even though the page sizes it differently', () => {
    const { shell, drop } = page('project-1');
    drop([{ name: 'src', size: -1, modified: 5000, path: '/shop/src' }]);

    expect(shell.pathOf({ name: 'src', size: 64, lastModified: 5000 })).toBe('/shop/src');
  });
});

describe('a folder dropped on the window', () => {
  it('is opened by the app, so the page leaves it alone', () => {
    const { shell, drop } = page('project-1');
    drop([{ name: 'src', size: -1, modified: 5000, path: '/shop/src', folder: true }, { name: 'a.png', size: 1, modified: 5000, path: '/a.png' }]);

    expect(shell.opensFolder({ name: 'src', size: 64, lastModified: 5000 })).toBe(true);
    expect(shell.opensFolder({ name: 'a.png', size: 1, lastModified: 5000 })).toBe(false);
  });
});

describe('play asking to fill the screen', () => {
  it('asks the app for the window, both ways', () => {
    const { shell, sent } = page('project-1');
    shell.immersive(true);
    shell.immersive(false);

    expect(sent.filter(([command]) => command === 'immersive')).toEqual([['immersive', { on: true }], ['immersive', { on: false }]]);
  });
});
