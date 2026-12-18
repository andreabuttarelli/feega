import { describe, expect, it, vi } from 'vitest';
import { Outcome } from '../../share-protocol/src/p2p';
import type { Link, LinkReply } from './bridge';
import { FAILURE_MEMO_MS, startBridge, type LoaderDeps } from './loader';

type Listener = (event: { data: unknown; ports: MessagePort[] }) => void;

function rig(over: Partial<LoaderDeps> = {}) {
  const listeners: Listener[] = [];
  const posted: unknown[] = [];
  const memo = new Map<string, string>();
  const reports: Outcome[] = [];
  const closers: (() => void)[] = [];
  const link: Link = {
    get: vi.fn(async (): Promise<LinkReply> => ({ status: 200, headers: { 'content-type': 'text/css' }, body: Uint8Array.of(1, 2) })),
    close: vi.fn(),
    onClose: (listener) => void closers.push(listener)
  };
  const deps: LoaderDeps = {
    supported: true,
    now: () => 1_000_000,
    connect: async () => link,
    memo: { read: (key) => memo.get(key) ?? null, write: (key, value) => void memo.set(key, value) },
    worker: async () => ({ post: (message) => void posted.push(message), listen: (listener) => void listeners.push(listener) }),
    report: (outcome) => void reports.push(outcome),
    ...over
  };
  const ask = (data: unknown) => {
    const replies: unknown[] = [];
    const port = { postMessage: (value: unknown) => void replies.push(value) } as unknown as MessagePort;
    listeners.forEach((listener) => listener({ data, ports: [port] }));
    return replies;
  };
  return { deps, link, posted, memo, reports, closers, ask };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('the page bridge', () => {
  it('tells the worker it is ready once the channel is verified', async () => {
    const { deps, posted } = rig();

    await startBridge(deps);

    expect(posted).toEqual([{ kind: 'ready' }]);
  });

  it('answers a worker request for a static file with what the channel carried', async () => {
    const { deps, link, ask } = rig();
    await startBridge(deps);

    const replies = ask({ kind: 'get', path: '/a.css', headers: { accept: 'text/css' } });
    await settle();

    expect(link.get).toHaveBeenCalledWith('/a.css', { accept: 'text/css' });
    expect(replies).toEqual([{ status: 200, headers: { 'content-type': 'text/css' }, body: Uint8Array.of(1, 2).buffer }]);
  });

  it('answers with an error when the channel fails, so the worker uses the relay', async () => {
    const { deps, link, ask } = rig();
    (link.get as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('closed'));
    await startBridge(deps);

    const replies = ask({ kind: 'get', path: '/a.css', headers: {} });
    await settle();

    expect(replies).toEqual([{ error: 'closed' }]);
  });

  it('refuses a path that is not a local path', async () => {
    const { deps, link, ask } = rig();
    await startBridge(deps);

    const replies = ask({ kind: 'get', path: 'http://10.0.0.1/x', headers: {} });
    await settle();

    expect(link.get).not.toHaveBeenCalled();
    expect(replies).toEqual([{ error: 'bad path' }]);
  });

  it('reports a fallback and remembers it when the attempt fails', async () => {
    const { deps, posted, reports, memo } = rig({ connect: async () => Promise.reject(new Error('timed out')) });

    await startBridge(deps);

    expect(reports).toEqual([Outcome.Fallback]);
    expect(posted).toEqual([]);
    expect(memo.size).toBe(1);
  });

  it('does not count a fallback when the host never offered direct connections', async () => {
    const { deps, reports, memo } = rig({ connect: async () => Promise.reject(new Error('unavailable')) });

    await startBridge(deps);

    expect(reports).toEqual([]);
    expect(memo.size).toBe(1);
  });

  it('does not try again for a while after a failure, and tries again later', async () => {
    const first = rig({ connect: async () => Promise.reject(new Error('x')) });
    await startBridge(first.deps);
    const connect = vi.fn(async () => first.link);

    await startBridge({ ...first.deps, connect, now: () => 1_000_000 + FAILURE_MEMO_MS - 1 });
    expect(connect).not.toHaveBeenCalled();
    await startBridge({ ...first.deps, connect, now: () => 1_000_000 + FAILURE_MEMO_MS + 1 });

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('does nothing in a browser without the needed features', async () => {
    const connect = vi.fn();
    const { deps, reports } = rig({ supported: false, connect });

    await startBridge(deps);

    expect(connect).not.toHaveBeenCalled();
    expect(reports).toEqual([]);
  });

  it('tells the worker to stop sending when the channel closes', async () => {
    const { deps, posted, closers } = rig();
    await startBridge(deps);

    closers.forEach((listener) => listener());

    expect(posted).toEqual([{ kind: 'ready' }, { kind: 'gone' }]);
  });
});
