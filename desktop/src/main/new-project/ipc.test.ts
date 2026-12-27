import { describe, expect, it } from 'vitest';
import { BuildFailure, RequestKind, type Builder, type LookMaker } from '../../../../packages/home-ui/src/new-project/model';
import { Channel } from '../types';
import { registerNewProject, type NewProjectPush } from './ipc';

const request = { text: 'a site', kind: RequestKind.Site };

const setup = (maker: Partial<LookMaker> = {}, builder: Partial<Builder> = {}) => {
  const handlers = new Map<Channel, (event: unknown, ...args: never[]) => unknown>();
  const pushed: NewProjectPush[] = [];
  registerNewProject((channel, handler) => void handlers.set(channel, handler), {
    maker: { make: async () => undefined, change: async () => undefined, ...maker },
    builder: { build: async () => ({ ok: true, path: '/p' }), ...builder },
    agents: () => [{ id: 'claude', label: 'Claude Code' }],
    bring: async () => ({ ok: true, dir: '/p' }),
    push: (message) => void pushed.push(message)
  });
  const call = (channel: Channel, ...args: unknown[]) => (handlers.get(channel) as (event: unknown, ...rest: unknown[]) => Promise<unknown>)({}, ...args);

  return { call, pushed };
};

describe('new project channels', () => {
  it('lists the agents the machine has', async () => {
    expect(await setup().call(Channel.NewProjectAgents)).toEqual([{ id: 'claude', label: 'Claude Code' }]);
  });

  it('passes maker events to the window under the id of the call, then ends the call', async () => {
    const { call, pushed } = setup({ make: async (_request, _round, _slots, emit) => emit({ kind: 'failed', slot: 1, reason: 'timeout' as never }) });
    await call(Channel.NewProjectMake, 7, request, 0, [1]);

    expect(pushed).toEqual([{ id: 7, event: { kind: 'failed', slot: 1, reason: 'timeout' } }, { id: 7, event: { kind: 'end' } }]);
  });

  it('aborts the running call when the window cancels it', async () => {
    let seen: AbortSignal | null = null;
    const { call } = setup({
      make: (_request, _round, _slots, _emit, signal) =>
        new Promise<void>((resolve) => {
          seen = signal;
          signal.addEventListener('abort', () => resolve());
        })
    });
    const running = call(Channel.NewProjectMake, 3, request, 0, [0]);
    await call(Channel.NewProjectCancel, 3);
    await running;

    expect((seen as AbortSignal | null)?.aborted).toBe(true);
  });

  it('returns the build result and relays the lines', async () => {
    const { call, pushed } = setup({}, { build: async (_plan, onLine) => (onLine({ text: 'Setting up', detail: '', step: 1, steps: 4 }), { ok: false, reason: BuildFailure.FolderExists }) });

    expect(await call(Channel.NewProjectBuild, 9, {})).toEqual({ ok: false, reason: BuildFailure.FolderExists });
    expect(pushed[0].event).toMatchObject({ kind: 'line' });
  });
});
