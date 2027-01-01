import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import type { LeaseHost } from '../../inspect/src/lease/host';
import type { Transport } from '../../inspect/src/host/platform';
import { leasedTransport, sandboxLeased, SILENT_WORK_MS } from './lease';

function rig() {
  let at = 0;
  const events: string[] = [];
  const sent: ViewMessage[] = [];
  let handler: (message: HostMessage) => unknown = () => undefined;
  const received: HostMessage[] = [];
  const base: Transport = { send: (message) => void sent.push(message), receive: (handle) => void (handler = handle) };
  const host: LeaseHost = { use: () => void events.push('use'), stay: async () => void events.push('stay'), tick: async () => undefined };
  const { transport, beat } = leasedTransport(base, host, () => at);
  transport.receive((message) => void received.push(message));

  return { events, sent, received, transport, beat, pass: (ms: number) => void (at += ms), hear: (message: HostMessage) => handler(message) };
}

describe('the editor channel seen by the machine lease', () => {
  it.each([
    [{ kind: ToHost.Active } as HostMessage],
    [{ kind: ToHost.AiSend, text: 'hi', context: null, images: [] } as HostMessage],
    [{ kind: ToHost.AgentRunApprove, id: 'r1' } as HostMessage],
    [{ kind: ToHost.Selected } as unknown as HostMessage],
    [{ kind: ToHost.View } as unknown as HostMessage]
  ])('counts %j from the person as use', (message) => {
    const { events, hear } = rig();

    hear(message);

    expect(events).toEqual(['use']);
  });

  it('counts an agent working as use', () => {
    const { events, transport } = rig();

    transport.send({ kind: ToView.AgentPause, paused: false } as ViewMessage);
    transport.send({ kind: ToView.AgentStep, entry: {} } as unknown as ViewMessage);

    expect(events).toEqual(['use']);
  });

  it('counts a silent agent as use for as long as it works', () => {
    const { events, beat, transport } = rig();
    const say = (running: boolean, waiting = false) => transport.send({ kind: ToView.AiChats, chats: [{ id: 'a', running: false, waiting: false }, { id: 'b', running, waiting }] } as unknown as ViewMessage);

    say(true);
    beat();
    beat();
    say(true, true);
    beat();
    say(false);
    beat();

    expect(events).toEqual(['use', 'use']);
  });

  it('stops counting an agent that is stuck, until it shows a sign of life', () => {
    const { events, beat, transport, pass } = rig();
    const running = { kind: ToView.AiChats, chats: [{ id: 'a', running: true, waiting: false }] } as unknown as ViewMessage;

    transport.send(running);
    pass(SILENT_WORK_MS);
    beat();
    pass(1);
    transport.send(running);
    beat();
    expect(events).toEqual(['use']);

    transport.send({ kind: ToView.AiEvent, chat: 'a', event: {} } as unknown as ViewMessage);
    beat();
    expect(events).toEqual(['use', 'use']);
  });

  it('gives each chat its own silence', () => {
    const { events, beat, transport, pass } = rig();
    const chats = (...ids: string[]) => transport.send({ kind: ToView.AiChats, chats: ids.map((id) => ({ id, running: true, waiting: false })) } as unknown as ViewMessage);

    chats('a');
    pass(SILENT_WORK_MS);
    chats('a', 'b');
    pass(1);
    beat();
    expect(events).toEqual(['use']);

    pass(SILENT_WORK_MS);
    transport.send({ kind: ToView.AiEvent, chat: 'idle', event: {} } as unknown as ViewMessage);
    beat();
    expect(events).toEqual(['use']);
  });

  it('does not count idle traffic', () => {
    const { events, hear, transport } = rig();

    hear({ kind: ToHost.Ready } as HostMessage);
    transport.send({ kind: ToView.AiList } as unknown as ViewMessage);

    expect(events).toEqual([]);
  });

  it('keeps the lease messages to itself and passes the rest on', () => {
    const { received, hear } = rig();

    hear({ kind: ToHost.Active });
    hear({ kind: ToHost.Stay });
    hear({ kind: ToHost.Ready } as HostMessage);

    expect(received).toEqual([{ kind: ToHost.Ready }]);
  });

  it('one click on stay renews the lease', () => {
    const { events, hear } = rig();

    hear({ kind: ToHost.Stay });

    expect(events).toEqual(['stay']);
  });

  it('passes what the host sends through unchanged', () => {
    const { sent, transport } = rig();

    transport.send({ kind: ToView.AgentPause, paused: true });

    expect(sent).toEqual([{ kind: ToView.AgentPause, paused: true }]);
  });
});

describe('the warning the machine sends to the editor', () => {
  it('carries the reason when the team limit will stop the machine', async () => {
    const sent: ViewMessage[] = [];
    const ticks: (() => void)[] = [];
    const base: Transport = { send: (message) => void sent.push(message), receive: () => undefined };
    sandboxLeased(base, { lease: async () => ({ stopsInMs: 420_000, because: 'cap' }) }, { every: (run) => void ticks.push(run) });

    ticks[0]();
    await new Promise((resolve) => setTimeout(resolve, 0));
    ticks[0]();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(sent).toContainEqual({ kind: ToView.StillThere, seconds: 420, because: 'cap' });
  });
});
