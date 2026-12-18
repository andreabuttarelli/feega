import { P2P_PATHS } from '../../share-protocol/src/p2p';

export type BridgeClient = { ask: (message: unknown) => Promise<unknown> };

type RequestLike = { method: string; destination: string; url: string };

type BridgeReply = { status: number; headers: Record<string, string>; body: ArrayBuffer };

const STATIC = new Set(['script', 'style', 'image', 'font', 'audio', 'video', 'track', 'manifest', 'worker']);
const FEEGA_PREFIX = '/__feega/';
const NO_BODY = new Set([101, 204, 205, 304]);
const DROPPED = new Set(['set-cookie', 'set-cookie2']);
const BRIDGE_MS = 10_000;

export const routable = (request: RequestLike, origin: string): boolean => {
  if (request.method !== 'GET' || !STATIC.has(request.destination)) {
    return false;
  }
  const url = new URL(request.url);

  return url.origin === origin && !url.pathname.startsWith(FEEGA_PREFIX) && !P2P_PATHS.includes(url.pathname);
};

const isReply = (value: unknown): value is BridgeReply => {
  const reply = value as BridgeReply | null;

  return typeof reply?.status === 'number' && reply.body instanceof ArrayBuffer && typeof reply.headers === 'object';
};

export async function bridgeAsk(bridge: BridgeClient, path: string, headers: Record<string, string>, ms = BRIDGE_MS): Promise<Response | null> {
  const silent = new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
  const reply = await Promise.race([bridge.ask({ kind: 'get', path, headers }), silent]).catch(() => null);
  if (!isReply(reply)) {
    return null;
  }
  const kept = Object.entries(reply.headers).filter(([name]) => !DROPPED.has(name.toLowerCase()));

  return new Response(NO_BODY.has(reply.status) ? null : reply.body, { status: reply.status, headers: kept });
}
