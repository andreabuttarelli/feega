import { describe, expect, it } from 'vitest';
import { BuildFailure, FailReason, RequestKind, Source, type BuildPlan, type MakerEvent } from '../../../packages/home-ui/src/new-project/model';
import { looksFor } from '../../../packages/home-ui/src/new-project/scripted';
import type { NewProjectPush } from '../main/new-project/ipc';
import { hostPorts, type HostBridge } from './new-project-ports';

const request = { text: 'a site', kind: RequestKind.Site };
const NEVER = new AbortController().signal;

const setup = (overrides: Partial<HostBridge> = {}) => {
  let listener: (message: NewProjectPush) => void = () => undefined;
  const cancelled: number[] = [];
  const calls: number[] = [];
  const bridge: HostBridge = {
    agents: async () => [{ id: 'claude', label: 'Claude Code' }],
    make: async (id) => void calls.push(id),
    change: async (id) => void calls.push(id),
    build: async (id) => (calls.push(id), { ok: true, path: '/p' }),
    cancel: async (id) => void cancelled.push(id),
    onEvent: (next) => void (listener = next),
    ...overrides
  };

  return { ports: hostPorts(bridge), emit: (message: NewProjectPush) => listener(message), cancelled, calls };
};

describe('hostPorts', () => {
  it('lists the installed agents', async () => {
    expect(await setup().ports.agents.installed()).toEqual([{ id: 'claude', label: 'Claude Code' }]);
  });

  it('gives each call its own id and routes events by it', () => {
    const harness = setup();
    const first: MakerEvent[] = [];
    const second: MakerEvent[] = [];
    harness.ports.maker.make(request, 0, [0], (event) => first.push(event), NEVER);
    harness.ports.maker.make(request, 0, [1], (event) => second.push(event), NEVER);
    harness.emit({ id: harness.calls[1], event: { kind: 'failed', slot: 1, reason: FailReason.Timeout } });

    expect(first).toEqual([]);
    expect(second).toEqual([{ kind: 'failed', slot: 1, reason: FailReason.Timeout }]);
  });

  it('hears events that arrive after the host answered', async () => {
    const harness = setup();
    const heard: MakerEvent[] = [];
    const running = harness.ports.maker.make(request, 0, [0], (event) => heard.push(event), NEVER);
    await Promise.resolve();
    harness.emit({ id: harness.calls[0], event: { kind: 'failed', slot: 0, reason: FailReason.Timeout } });
    harness.emit({ id: harness.calls[0], event: { kind: 'end' } });
    await running;

    expect(heard).toEqual([{ kind: 'failed', slot: 0, reason: FailReason.Timeout }]);
  });

  it('tells the host to cancel when the signal aborts', async () => {
    const control = new AbortController();
    const harness = setup({ make: () => new Promise<void>(() => undefined) });
    void harness.ports.maker.make(request, 0, [0], () => undefined, control.signal);
    control.abort();

    expect(harness.cancelled).toHaveLength(1);
  });

  it('returns the build result and relays the lines', async () => {
    let id = -1;
    const harness = setup({ build: async (given) => ((id = given), { ok: false, reason: BuildFailure.FolderExists }) });
    const lines: string[] = [];
    const plan = { source: Source.NewLook, look: looksFor(request.text, 0)[0] } as BuildPlan;
    const running = harness.ports.builder.build(plan, (line) => lines.push(line.text), NEVER);
    harness.emit({ id, event: { kind: 'line', line: { text: 'Setting up', detail: '', step: 1, steps: 4 } } });
    harness.emit({ id, event: { kind: 'end' } });

    expect(await running).toEqual({ ok: false, reason: BuildFailure.FolderExists });
    expect(lines).toEqual(['Setting up']);
  });
});
