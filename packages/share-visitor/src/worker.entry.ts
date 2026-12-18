import { bridgeAsk, routable, type BridgeClient } from './worker';

declare const self: ServiceWorkerGlobalScope;

const FORWARDED = ['accept', 'accept-language', 'range', 'if-none-match', 'if-modified-since'];
let bridgeId: string | null = null;

const clientOf = async (): Promise<BridgeClient | null> => {
  const found = bridgeId ? await self.clients.get(bridgeId) : undefined;
  if (!found) {
    return null;
  }

  return {
    ask: (message) =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolve(event.data);
        found.postMessage(message, [channel.port2]);
      })
  };
};

const headersOf = (request: Request): Record<string, string> => Object.fromEntries(FORWARDED.flatMap((name) => (request.headers.get(name) ? [[name, request.headers.get(name) as string]] : [])));

async function serve(request: Request): Promise<Response> {
  const bridge = await clientOf();
  const url = new URL(request.url);
  const direct = bridge ? await bridgeAsk(bridge, url.pathname + url.search, headersOf(request)) : null;

  return direct ?? fetch(request);
}

const sourceId = (source: ExtendableMessageEvent['source']): string | null => (source && 'id' in source ? source.id : null);

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('message', (event) => {
  const kind = (event.data as { kind?: string } | null)?.kind;
  if (kind === 'ready') {
    bridgeId = sourceId(event.source);
  }
  if (kind === 'gone' && sourceId(event.source) === bridgeId) {
    bridgeId = null;
  }
});
self.addEventListener('fetch', (event) => {
  if (!bridgeId || !routable(event.request, self.location.origin)) {
    return;
  }
  event.respondWith(serve(event.request));
});
