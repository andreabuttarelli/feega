import { expect, it, vi } from 'vitest';
import { laterWorker } from './later-worker';
import type { WorkerLike } from './worker-sandbox';

const settled = () => new Promise((done) => setTimeout(done));

function setup() {
  const real: WorkerLike = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null };
  const load = vi.fn(async () => ({ default: class { constructor() { return real; } } as unknown as new () => Worker }));

  return { real, load, worker: laterWorker(load)() };
}

const command = { type: 'signal', signal: 'command', payload: { command: 'open' } };

it('starts a built-in plugin at its first message and delivers all of them in order', async () => {
  const { real, load, worker } = setup();
  const heard = vi.fn();
  worker.onmessage = heard;
  expect(load).not.toHaveBeenCalled();

  worker.postMessage(command);
  worker.postMessage({ ...command, payload: { command: 'close' } });
  await settled();
  worker.postMessage({ ...command, payload: { command: 'last' } });
  real.onmessage?.({ data: 'answer' });

  expect(load).toHaveBeenCalledTimes(1);
  expect(vi.mocked(real.postMessage).mock.calls.map(([sent]) => (sent as typeof command).payload.command)).toEqual(['open', 'close', 'last']);
  expect(heard).toHaveBeenCalledWith({ data: 'answer' });
});

it('sleeps on while nothing is selected', () => {
  const { load, worker } = setup();
  worker.postMessage({ type: 'signal', signal: 'selection', payload: { selection: null } });

  expect(load).not.toHaveBeenCalled();
});

it('never starts a plugin that was closed while loading', async () => {
  const { real, worker } = setup();
  worker.postMessage(command);
  worker.terminate();
  await settled();

  expect(real.postMessage).not.toHaveBeenCalled();
});
