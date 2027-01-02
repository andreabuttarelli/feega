import { deskActLine, type RemoteAct } from '../../desk-wire';
import { reachedIn, reachLine, secretIn, sidebarIn, type ReachAt, type Sidebar } from './desk-lines';

const OPENING_LIMIT_MS = 90_000;

export type DeskLink = {
  listen: (input: NodeJS.ReadableStream) => void;
  present: () => boolean;
  secret: () => string | null;
  reach: (key: string) => Promise<ReachAt | null>;
  sidebar: () => Sidebar | null;
  act: (ask: RemoteAct) => void;
  onSidebar: (listener: () => void) => () => void;
};

export function deskLink(print: (line: string) => void, limit = OPENING_LIMIT_MS): DeskLink {
  const waiting = new Map<string, { answer: Promise<ReachAt | null>; settle: (at: ReachAt | null) => void }>();
  const sidebarListeners = new Set<() => void>();
  let latestSidebar: Sidebar | null = null;
  let secret: string | null = null;
  let buffer = '';

  const take = (line: string) => {
    secret = secretIn(line) ?? secret;
    const at = reachedIn(line);
    at && waiting.get(at.key)?.settle(at.url ? at : null);
    const next = sidebarIn(line);
    if (next) {
      latestSidebar = next;
      sidebarListeners.forEach((listener) => listener());
    }
  };

  const listen = (input: NodeJS.ReadableStream) =>
    void input.on('data', (chunk: Buffer | string) => {
      const lines = `${buffer}${String(chunk)}`.split('\n');
      buffer = lines.pop() ?? '';
      lines.forEach(take);
    });

  const ask = (key: string) => {
    let settle: (at: ReachAt | null) => void = () => undefined;
    const answer = new Promise<ReachAt | null>((resolve) => {
      const timer = setTimeout(() => settle(null), limit);
      settle = (at) => (clearTimeout(timer), waiting.delete(key), resolve(at));
    });
    waiting.set(key, { answer, settle });
    print(reachLine(key));

    return answer;
  };

  return {
    listen,
    present: () => secret !== null,
    secret: () => secret,
    reach: (key) => (secret === null ? Promise.resolve(null) : (waiting.get(key)?.answer ?? ask(key))),
    sidebar: () => latestSidebar,
    act: (ask) => print(deskActLine(ask)),
    onSidebar: (listener) => {
      sidebarListeners.add(listener);

      return () => {
        sidebarListeners.delete(listener);
      };
    }
  };
}
