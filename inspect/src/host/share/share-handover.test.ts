import { expect, it, vi } from 'vitest';
import type { CommentsCloud } from '../comments';
import { Transport } from './p2p/transport';
import type { ShareApi, ShareHostDeps } from './share-host';
import { cloudShare, type ShareHooks } from './share-port-factory';

const host = vi.hoisted(() => ({ deps: null as unknown, request: null as unknown }));

vi.mock('./share-host', () => ({
  shareHost: (deps: unknown) => {
    host.deps = deps;

    return { start: async (request: unknown) => ((host.request = request), { id: 's1' }), stop: async () => undefined };
  }
}));

const hooks = (more: Partial<ShareHooks> = {}): ShareHooks => ({ onPresence: () => undefined, onAgents: () => undefined, onEnded: () => undefined, ...more });
const ask = { dir: '/app', projectName: 'app', editorUrl: 'http://127.0.0.1:1/' };
const cloud = () => cloudShare({ api: {} as ShareApi & CommentsCloud['api'], relayUrl: 'ws://127.0.0.1:1', send: fetch, editorUrl: async () => null }).share;

it('shows the site the next controller knows once the files have arrived', async () => {
  const share = cloud();
  await share.control(hooks()).start({ ...ask, appNow: () => null });
  const appNow = (host.request as { appNow: () => string | null }).appNow;
  expect(appNow()).toBeNull();

  await share.control(hooks()).start({ ...ask, appNow: () => 'http://localhost:3000/' });

  expect(appNow()).toBe('http://localhost:3000/');
});

it('tells the next controller how visitors are connected, and forgets it when the share stops', async () => {
  const share = cloud();
  const first = share.control(hooks());
  await first.start(ask);
  (host.deps as ShareHostDeps).onTransport?.('s1', Transport.P2p);

  const told = vi.fn();
  const second = share.control(hooks({ onTransport: told }));
  await Promise.resolve();
  expect(told).toHaveBeenCalledExactlyOnceWith(Transport.P2p);

  await second.stop('s1');
  const later = vi.fn();
  share.control(hooks({ onTransport: later }));
  await Promise.resolve();
  expect(later).not.toHaveBeenCalled();
});
