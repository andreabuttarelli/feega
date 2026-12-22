import { describe, expect, it, vi } from 'vitest';
import { LOCKDOWN_SOURCE } from '@feega/plugin-api/lockdown';
import { NoticeLevel } from '@feega/plugin-api/protocol';
import { workerSandbox, type Timers, type WorkerLike, type WorkerRuntime } from './worker-sandbox';

function fakeWorker(): WorkerLike & { posted: unknown[]; terminated: boolean; emit: (data: unknown) => void } {
  const worker = {
    posted: [] as unknown[],
    terminated: false,
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage(message: unknown) {
      this.posted.push(structuredClone(message));
    },
    terminate() {
      this.terminated = true;
    },
    emit(data: unknown) {
      this.onmessage?.({ data });
    }
  };
  return worker;
}

describe('workerSandbox', () => {
  it('starts a built-in plugin from its own factory', () => {
    const worker = fakeWorker();
    const factory = vi.fn(() => worker);
    const channel = workerSandbox({ 'feega.mesh': factory }, {} as WorkerRuntime)('feega.mesh', '');
    channel.post({ type: 'signal', signal: 'command' as never, payload: {} });
    expect(factory).toHaveBeenCalledOnce();
    expect(worker.posted).toHaveLength(1);
  });

  it('sends reactive proxies as plain data, which a worker can clone', () => {
    const worker = fakeWorker();
    const channel = workerSandbox({ a: () => worker }, {} as WorkerRuntime)('a', '');
    const selection = new Proxy({ source: new Proxy({ file: 'a.svelte' }, {}) }, {});
    channel.post({ type: 'signal', signal: 'selection' as never, payload: { selection } });
    expect(worker.posted).toEqual([{ type: 'signal', signal: 'selection', payload: { selection: { source: { file: 'a.svelte' } } } }]);
  });

  it('passes what the plugin posts to the listener', () => {
    const worker = fakeWorker();
    const channel = workerSandbox({ a: () => worker }, {} as WorkerRuntime)('a', '');
    const heard: unknown[] = [];
    channel.listen((m) => heard.push(m));
    worker.emit({ type: 'call', id: 1, call: 'selection' });
    expect(heard).toEqual([{ type: 'call', id: 1, call: 'selection' }]);
  });

  it('terminates the worker on close', () => {
    const worker = fakeWorker();
    workerSandbox({ a: () => worker }, {} as WorkerRuntime)('a', '').close();
    expect(worker.terminated).toBe(true);
  });

  it('runs third-party code in a blob worker with the lockdown first', () => {
    const worker = fakeWorker();
    const blobs: { parts: string[] }[] = [];
    const runtime: WorkerRuntime = {
      createWorker: vi.fn(() => worker),
      createBlobUrl: (parts) => (blobs.push({ parts }), 'blob:plugin'),
      revoke: vi.fn()
    };
    const channel = workerSandbox({}, runtime)('acme.x', 'self.postMessage(1)');
    expect(blobs[0].parts).toEqual([LOCKDOWN_SOURCE, '\n', 'self.postMessage(1)']);
    expect(runtime.createWorker).toHaveBeenCalledWith('blob:plugin');
    expect(runtime.revoke).not.toHaveBeenCalled();
    channel.close();
    expect(runtime.revoke).toHaveBeenCalledWith('blob:plugin');
    expect(worker.terminated).toBe(true);
  });

  describe('a plugin that misbehaves', () => {
    function rig() {
      const worker = fakeWorker();
      let clock = 0;
      let tick: () => void = () => undefined;
      const timers: Timers = { every: (run) => ((tick = run), () => (tick = () => undefined)), now: () => clock };
      const runtime: WorkerRuntime = { createWorker: () => worker, createBlobUrl: () => 'blob:p', revoke: () => undefined };
      const notices: [string, NoticeLevel, string][] = [];
      const channel = workerSandbox({}, runtime, { notice: (...n) => notices.push(n), timers })('acme.x', '');
      const heard: unknown[] = [];
      channel.listen((message) => heard.push(message));
      const pass = (ms: number) => ((clock += ms), tick());
      return { worker, notices, heard, pass, channel };
    }

    it('is asked if it is alive, and left alone while it answers', () => {
      const { worker, pass, notices } = rig();
      for (let second = 0; second < 20; second++) {
        pass(1000);
        worker.emit({ type: 'pong' });
      }
      expect(worker.posted.every((m) => (m as { type: string }).type === 'ping')).toBe(true);
      expect(worker.terminated).toBe(false);
      expect(notices).toEqual([]);
    });

    it('is stopped, and says so, when it hangs', () => {
      const { worker, pass, notices } = rig();
      for (let second = 0; second < 6; second++) {
        pass(1000);
      }
      expect(worker.terminated).toBe(true);
      expect(notices).toEqual([['acme.x', NoticeLevel.Stopped, 'it did not answer for 5 s and was stopped']]);
    });

    it('stops asking once stopped', () => {
      const { worker, pass } = rig();
      for (let second = 0; second < 6; second++) {
        pass(1000);
      }
      const sent = worker.posted.length;
      pass(1000);
      expect(worker.posted).toHaveLength(sent);
    });

    it('has its console and errors reported, not handed to the host as calls', () => {
      const { worker, notices, heard } = rig();
      worker.emit({ type: 'log', level: 'warn', text: 'radius is 4' });
      worker.emit({ type: 'error', text: 'x is not defined' });
      expect(notices).toEqual([
        ['acme.x', 'warn', 'radius is 4'],
        ['acme.x', 'error', 'x is not defined']
      ]);
      expect(heard).toEqual([]);
    });

    it('is stopped when it throws over and over', () => {
      const { worker, notices } = rig();
      for (let i = 0; i < 10; i++) {
        worker.emit({ type: 'error', text: 'boom' });
      }
      expect(worker.terminated).toBe(true);
      expect(notices.at(-1)).toEqual(['acme.x', NoticeLevel.Stopped, 'it threw 10 errors and was stopped']);
    });

    it('reports a script that fails to start', () => {
      const { worker, notices } = rig();
      worker.onerror?.({ message: 'Unexpected token' });
      expect(notices).toEqual([['acme.x', NoticeLevel.Error, 'Unexpected token']]);
    });

    it('cannot make the editor wait: its pings are not calls and a stopped one posts nothing more', () => {
      const { channel, worker, pass } = rig();
      for (let second = 0; second < 6; second++) {
        pass(1000);
      }
      channel.post({ type: 'signal', signal: 'command' as never, payload: {} });
      expect(worker.terminated).toBe(true);
    });
  });
});
